"""Browser bridge between JavaScript (Pyodide) and the unmodified `thegame` engine.

All public functions return JSON strings so JS receives plain objects with no
PyProxy lifecycle overhead.
"""

from __future__ import annotations

import json
from collections import deque
from typing import Any

from thegame import __version__, data, floor, glyphs, rules, save as saves
from thegame.creatures import SLOTS, Behavior
from thegame.game import Game, Kind, Message
from thegame.items import worth
from thegame.story import stories

GAME: Game | None = None

VILLAIN_STAGES = [
    "{villain} has heard of you.",
    "{villain} is angry, and hunting for you.",
    "{villain} is afraid of you.",
]


def _serialize_messages(messages: list[Message]) -> list[dict[str, str]]:
    return [{"text": m.text, "kind": m.kind.value} for m in messages]


def _band_id(game: Game) -> str:
    if game.place == "town":
        return "town"
    if game.place == "outpost":
        return "outpost"
    if 11 <= game.depth <= 15:
        return "sunken"
    if 16 <= game.depth <= 20:
        return "burning"
    return "dungeon"


def _item_info(game: Game, item, index: int | None = None) -> dict[str, Any]:
    p = game.player
    slot = p.slot_of(item)
    return {
        "index": index,
        "name": item.name,
        "called": item.called,
        "kind": item.kind,
        "description": item.description,
        "slot": item.slot,
        "equipped_slot": slot,
        "usable": item.usable,
        "needs_aim": game.needs_aim(item.name) if item.usable else False,
        "edible": item.kind == "food",
        "equippable": item.kind in ("weapon", "armor", "bow", "ring", "amulet"),
        "zappable": item.kind == "wand" and item.charges > 0,
        "key_item": item.key_item,
        "count": item.count,
        "charges": item.charges,
        "attack_bonus": item.attack_bonus,
        "defense_bonus": item.defense_bonus,
        "element": item.element,
        "power": item.power,
        "two_handed": item.two_handed,
        "worth": worth(item),
    }


def _map_snapshot(game: Game) -> dict[str, Any]:
    """Rich tile snapshot of everything seen, currently visible, or sensed."""
    level = game.level
    see = floor.visible(level, game.pos)

    # Index features, encounters, chests, gold, items, corpses, monsters by position
    features_by_pos: dict[tuple[int, int], dict[str, Any]] = {}
    scenery_remembered: dict[tuple[int, int], dict[str, Any]] = {}
    encounters_by_pos: dict[tuple[int, int], dict[str, Any]] = {}

    for room in level.rooms.values():
        for f in room.features:
            if not f.at:
                continue
            if f.kind == "lore":
                features_by_pos[f.at] = {"name": f.name, "glyph": "?", "kind": "lore"}
            elif f.glyph:
                info = {"name": f.name, "glyph": f.glyph, "kind": "scenery"}
                features_by_pos[f.at] = info
                scenery_remembered[f.at] = info
        for e in room.encounters:
            if not e.at:
                continue
            if e.glyph:
                info = {"name": e.name, "glyph": e.glyph, "kind": "scenery", "done": e.done}
                features_by_pos[e.at] = info
                scenery_remembered[e.at] = info
            else:
                encounters_by_pos[e.at] = {
                    "kind": e.kind,
                    "name": e.name,
                    "done": e.done,
                }

    chests_by_pos: dict[tuple[int, int], dict[str, Any]] = {}
    for c in level.chests:
        if c.at:
            chests_by_pos[c.at] = {
                "name": c.name,
                "opened": c.opened,
                "locked": c.locked,
            }

    items_by_pos: dict[tuple[int, int], dict[str, Any]] = {}
    for item in level.items:
        if item.at:
            sym, meaning = floor.item_symbol(item)
            items_by_pos[item.at] = {
                "name": item.name,
                "called": item.called,
                "kind": item.kind,
                "glyph": sym,
                "meaning": meaning,
            }

    corpses_by_pos: dict[tuple[int, int], dict[str, Any]] = {}
    monsters_by_pos: dict[tuple[int, int], dict[str, Any]] = {}
    sensed: set[tuple[int, int]] = set()
    esp = bool(game.sensing or game.player.wears("esp"))

    for m in level.monsters:
        if not m.at:
            continue
        if not m.alive:
            corpses_by_pos.setdefault(m.at, {"name": m.name})
            continue
        # Respect disguised monsters (mimics & gargoyles) so the UI never leaks them!
        if m.behavior is Behavior.DISGUISED:
            if m.disguise == "chest":
                chests_by_pos[m.at] = {"name": "chest", "opened": False, "locked": False}
            else:
                features_by_pos[m.at] = {"name": m.disguise or "statue", "glyph": "Ω", "kind": "scenery"}
            continue
        state = "hostile"
        if m.role == "villain":
            state = "villain"
        elif m.asleep:
            state = "asleep"
        elif m.behavior is Behavior.FLEEING or m.afraid:
            state = "fleeing"
        elif m.behavior is Behavior.PASSIVE:
            state = "passive"
        monsters_by_pos[m.at] = {
            "name": m.name,
            "glyph": m.glyph or m.name[0],
            "role": m.role,
            "hp": m.health,
            "max_hp": m.max_health,
            "state": state,
        }
        if esp:
            sensed.add(m.at)

    positions = set(level.seen) | set(see) | sensed
    tiles_out: list[dict[str, Any]] = []

    for x, y in positions:
        pos = (x, y)
        vis = pos in see
        sensed_here = pos in sensed and not vis

        if sensed_here and pos not in level.seen:
            # ESP-sensed monster in unexplored dark rock
            m_info = monsters_by_pos.get(pos)
            if m_info:
                tiles_out.append({
                    "x": x, "y": y, "t": "unknown", "vis": False,
                    "monster": {**m_info, "sensed_only": True},
                })
            continue

        t_raw = floor.tile(level, pos)
        if t_raw == floor.ROCK and floor.lines_passage(level, pos):
            t_raw = floor.WALL

        if pos == level.up_at:
            t_name = "stairs_up"
        elif pos == level.down_at:
            t_name = "stairs_down"
        elif t_raw == floor.WALL:
            t_name = "wall"
        elif t_raw == floor.FLOOR:
            t_name = "floor"
        elif t_raw == floor.PASSAGE:
            t_name = "passage"
        elif t_raw == floor.DOOR:
            door_state = level.doors.get(pos, "open")
            t_name = "door_open" if not floor.shut(level, pos) else (
                "door_locked" if door_state == "locked" else "door_closed"
            )
        else:
            continue

        cell: dict[str, Any] = {"x": x, "y": y, "t": t_name, "vis": vis}

        if vis:
            if pos in features_by_pos:
                cell["feature"] = features_by_pos[pos]
            if pos in encounters_by_pos:
                cell["encounter"] = encounters_by_pos[pos]
            if pos in chests_by_pos:
                cell["chest"] = chests_by_pos[pos]
            if pos in level.gold:
                cell["gold"] = level.gold[pos]
            if pos in items_by_pos:
                cell["item"] = items_by_pos[pos]
            if pos in corpses_by_pos:
                cell["corpse"] = corpses_by_pos[pos]
            if pos in monsters_by_pos:
                cell["monster"] = {**monsters_by_pos[pos], "sensed_only": False}
        else:
            if pos in scenery_remembered:
                cell["feature"] = scenery_remembered[pos]
            if pos in encounters_by_pos and encounters_by_pos[pos]["kind"] == "event":
                cell["encounter"] = encounters_by_pos[pos]
            if sensed_here and pos in monsters_by_pos:
                cell["monster"] = {**monsters_by_pos[pos], "sensed_only": True}

        tiles_out.append(cell)

    return {
        "pos": [game.pos[0], game.pos[1]],
        "width": level.width,
        "height": level.height,
        "tiles": tiles_out,
    }


def _snapshot(game: Game) -> dict[str, Any]:
    p = game.player
    room = game.room
    story = game.story

    inv_names = {i.name for i in p.inventory if i.kind == "food"}
    edible_here = [name for name in game.edible() if name not in inv_names]

    merchant_obj = game.merchant()
    merchant_info = None
    if merchant_obj is not None:
        sellable_list = []
        for name, price in game.sellable():
            item = game.to_sell(name)
            using = game.in_use(item) if item else ""
            warn = game.sell_warning(name)
            sellable_list.append({
                "name": name,
                "price": price,
                "in_use": ("wielded" if using == "wielding" else "worn") if using else "",
                "warning": warn,
            })
        merchant_info = {
            "name": merchant_obj.name,
            "buyable": [
                {"name": name, "price": price, "can_afford": p.gold >= price}
                for name, price in game.buyable()
            ],
            "sellable": sellable_list,
        }

    quests_out = []
    if story.quests:
        q_specs = stories("quests")
        for qid, q in story.quests.items():
            spec = q_specs.get(qid, {})
            quests_out.append({
                "id": qid,
                "title": spec.get("title", qid),
                "state": q["state"],
                "depth": q.get("depth"),
            })

    stage_text = ""
    if not story.villain_dead and story.stage:
        stage_text = VILLAIN_STAGES[story.stage - 1].format(villain=story.villain["name"])

    return {
        "version": __version__,
        "where": game.where,
        "place": game.place,
        "depth": game.depth,
        "band": _band_id(game),
        "room_name": room.name if room else "A passage",
        "turn": game.turn,
        "revivals": game.revivals,
        "score": game.score,
        "over": game.over,
        "won": game.won,
        "fighting": game.fighting,
        "status_words": game.status_words,
        "ambience": game.ambience,
        "player": {
            "health": p.health,
            "max_health": p.max_health,
            "mana": p.mana,
            "max_mana": p.max_mana,
            "level": p.level,
            "experience": p.experience,
            "next_xp": rules.experience_to_level(p.level),
            "attack": p.total_attack,
            "defense": p.total_defense,
            "gold": p.gold,
            "food": p.food,
            "food_max": rules.FOOD_FULL,
            "hunger": p.hunger,
            "protection": p.protection,
            "effects": [
                {"name": e.name, "turns": e.turns, "damage": e.damage}
                for e in p.effects
            ],
        },
        "equipment": {
            slot: (_item_info(game, getattr(p, slot)) if getattr(p, slot) is not None else None)
            for slot in SLOTS
        },
        "inventory": [_item_info(game, item, idx) for idx, item in enumerate(p.inventory)],
        "actions": {
            "stairs": game.stairs_here(),
            "takeable": game.takeable(),
            "examinable": game.examinable(),
            "openable": game.openable(),
            "closable": game.closable(),
            "kickable": game.kickable(),
            "attackable": game.attackable(),
            "talkable": game.talkable(),
            "edible_here": edible_here,
            "zappable": game.zappable(),
            "cant_fire": game.cant_fire(),
            "can_fire": not bool(game.cant_fire()),
            "engulfed": p.has("engulfed"),
        },
        "dialogue": {
            "speaker": game.talking.name if game.talking else None,
            "answers": game.answers(),
        },
        "merchant": merchant_info,
        "story": {
            "title": story.title,
            "intro": story.intro,
            "goal": story.goal,
            "goal_text": story.goal_text,
            "goal_met": game.goal_met(),
            "villain_name": story.villain["name"],
            "villain_kind": story.villain["kind"],
            "villain_dead": story.villain_dead,
            "stage_text": stage_text,
            "quests": quests_out,
            "journal": list(story.journal),
            "deepest": game.deepest,
        },
        "map": _map_snapshot(game),
    }


def init_game(saved_json: str | None = None, seed: int | None = None) -> str:
    global GAME
    resumed = False
    old_save = False
    if saved_json:
        try:
            GAME = saves.from_dict(json.loads(saved_json))
            resumed = True
        except (ValueError, KeyError, TypeError, json.JSONDecodeError):
            GAME = Game(seed, town=True)
            old_save = True
    else:
        GAME = Game(seed, town=True)

    if resumed:
        messages = [
            Message("Welcome back. Your adventure continues where you left off.", Kind.INFO)
        ] + GAME.describe_here()
        autosave_json = None
    else:
        messages = []
        if old_save:
            messages.append(
                Message(
                    "Your saved game was from an older version and couldn't be loaded, "
                    "so a new adventure begins.",
                    Kind.INFO,
                )
            )
        messages += GAME.start()
        GAME.autosave_due = False
        autosave_json = json.dumps(saves.to_dict(GAME))

    sfx = list(GAME.sounds)
    GAME.sounds = []
    return json.dumps({
        "messages": _serialize_messages(messages),
        "sounds": sfx,
        "ambience": GAME.ambience,
        "autosave_json": autosave_json,
        "open_trade": False,
        "dead": GAME.over,
        "resumed": resumed,
        "state": _snapshot(GAME),
    })


def new_game(seed: int | None = None) -> str:
    global GAME
    GAME = Game(seed, town=True)
    messages = GAME.start()
    GAME.autosave_due = False
    sfx = list(GAME.sounds)
    GAME.sounds = []
    return json.dumps({
        "messages": _serialize_messages(messages),
        "sounds": sfx,
        "ambience": GAME.ambience,
        "autosave_json": json.dumps(saves.to_dict(GAME)),
        "open_trade": False,
        "dead": False,
        "state": _snapshot(GAME),
    })


def run_command(command: str, confirm_sell: str | None = None) -> str:
    assert GAME is not None
    if confirm_sell:
        GAME.sell_check = GAME.to_sell(confirm_sell)

    messages = GAME.do(command, echo=False)
    sfx = list(GAME.sounds)
    GAME.sounds = []

    only_error = bool(messages) and all(m.kind is Kind.ERROR for m in messages)
    autosave_json = None
    if not only_error and GAME.autosave_due and not GAME.fighting and not GAME.over:
        GAME.autosave_due = False
        autosave_json = json.dumps(saves.to_dict(GAME))

    open_trade = (
        not only_error
        and not GAME.over
        and GAME.greeted is not None
        and GAME.merchant() is GAME.greeted
    )

    return json.dumps({
        "messages": _serialize_messages(messages),
        "only_error": only_error,
        "sounds": sfx,
        "ambience": GAME.ambience,
        "autosave_json": autosave_json,
        "open_trade": open_trade,
        "dead": GAME.over,
        "state": _snapshot(GAME),
    })


def manual_save() -> str:
    assert GAME is not None
    if GAME.fighting:
        return json.dumps({
            "ok": False,
            "error": "You can't save in the middle of a fight.",
        })
    return json.dumps({
        "ok": True,
        "save_json": json.dumps(saves.to_dict(GAME)),
    })


def load_save(saved_json: str) -> str:
    global GAME
    prev_revivals = GAME.revivals if GAME is not None else 0
    prev_deaths = list(GAME.deaths) if GAME is not None else []
    try:
        loaded = saves.from_dict(json.loads(saved_json))
    except (ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        return json.dumps({"ok": False, "error": f"Could not load save: {exc}"})

    loaded.revivals = max(prev_revivals, loaded.revivals)
    if len(prev_deaths) > len(loaded.deaths):
        loaded.deaths = prev_deaths
    GAME = loaded
    messages = [Message("You return to your last save.", Kind.INFO)] + GAME.describe_here()
    sfx = list(GAME.sounds)
    GAME.sounds = []
    return json.dumps({
        "ok": True,
        "messages": _serialize_messages(messages),
        "sounds": sfx,
        "ambience": GAME.ambience,
        "save_json": json.dumps(saves.to_dict(GAME)),
        "state": _snapshot(GAME),
    })


def revive_from_save(saved_json: str) -> str:
    """Death revival: restore last save, increment revivals, trigger director mercy."""
    global GAME
    assert GAME is not None
    revivals = GAME.revivals + 1
    deaths = GAME.deaths + [GAME.depth]
    GAME = saves.from_dict(json.loads(saved_json))
    GAME.revivals = revivals
    GAME.deaths = deaths
    mercy = GAME.director.mercy(GAME)
    messages = (
        [
            Message(
                "Darkness takes you... and then, a breath. You wake where "
                f"you last saved. Revivals: {revivals}.",
                Kind.INFO,
            )
        ]
        + [Message(m, Kind.STORY) for m in mercy]
        + GAME.describe_here()
    )
    sfx = list(GAME.sounds)
    GAME.sounds = []
    return json.dumps({
        "messages": _serialize_messages(messages),
        "sounds": sfx,
        "ambience": GAME.ambience,
        "save_json": json.dumps(saves.to_dict(GAME)),
        "state": _snapshot(GAME),
    })


def find_path(tx: int, ty: int, max_steps: int = 80) -> str:
    """Shortest path of direction names from player to (tx, ty) through seen passable tiles.

    Routes through unlocked closed doors (emitting an extra step to open them) and
    allows targeting a monster, person, merchant, or closed door at the goal square.
    """
    assert GAME is not None
    level = GAME.level
    start = GAME.pos
    goal = (tx, ty)
    if start == goal:
        return json.dumps([])

    seen = level.seen | floor.visible(level, start)
    if goal not in seen:
        return json.dumps([])

    blocked_entities = {
        m.at for m in level.monsters if m.alive and m.at and m.at != goal
    } | {
        e.at for r in level.rooms.values() for e in r.encounters
        if e.at and not e.glyph and e.kind in ("character", "merchant") and e.at != goal
    }

    q = deque([start])
    # came_from[pos] = (prev_pos, dir_name, extra_open_step)
    came_from: dict[tuple[int, int], tuple[tuple[int, int], str, bool] | None] = {start: None}
    dist: dict[tuple[int, int], int] = {start: 0}

    # Prefer cardinal directions slightly for natural movement
    ordered_moves = [
        ("north", (0, -1)), ("south", (0, 1)), ("east", (1, 0)), ("west", (-1, 0)),
        ("northeast", (1, -1)), ("northwest", (-1, -1)),
        ("southeast", (1, 1)), ("southwest", (-1, 1)),
    ]

    found = False
    while q:
        cur = q.popleft()
        if cur == goal:
            found = True
            break
        if dist[cur] >= max_steps:
            continue
        for dname, (dx, dy) in ordered_moves:
            nxt = (cur[0] + dx, cur[1] + dy)
            if nxt in came_from or nxt not in seen:
                continue
            if nxt in blocked_entities:
                continue

            t_nxt = floor.tile(level, nxt)
            if t_nxt == floor.WALL or t_nxt == floor.ROCK:
                continue
            if dx != 0 and dy != 0:
                # Never squeeze diagonally past a wall corner or through a doorway
                if floor.tile(level, (cur[0] + dx, cur[1])) == floor.WALL or \
                   floor.tile(level, (cur[0], cur[1] + dy)) == floor.WALL:
                    continue
                if t_nxt == floor.DOOR or floor.tile(level, cur) == floor.DOOR:
                    continue

            if nxt == goal:
                came_from[nxt] = (cur, dname, False)
                found = True
                break

            # Allow routing through unlocked closed doors (takes 1 bump to open + 1 to enter)
            is_shut = floor.shut(level, nxt)
            if is_shut and level.doors.get(nxt) == "locked":
                continue

            if not is_shut and not floor.can_step(level, cur, nxt):
                continue

            came_from[nxt] = (cur, dname, is_shut)
            dist[nxt] = dist[cur] + (2 if is_shut else 1)
            q.append(nxt)
        if found:
            break

    if not found:
        return json.dumps([])

    steps: list[str] = []
    cur = goal
    while came_from[cur] is not None:
        prev, dname, needs_open = came_from[cur]  # type: ignore[misc]
        steps.append(dname)
        if needs_open:
            steps.append(dname)
        cur = prev
    steps.reverse()
    return json.dumps(steps)


def get_legend() -> str:
    """Return catalog data for the visual Help / Legend modal."""
    cat = glyphs.catalog(villains=False)
    return json.dumps({
        section: [{"glyph": g, "meaning": m, "name": w} for g, m, w in entries]
        for section, entries in cat.items()
    })
