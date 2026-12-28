"""把流程的记录翻成人话：哪一步是模型做的，哪一步是代码做的，用了多久。"""

MODEL_STEPS = ("extract", "improve")
_STATUS = {"OPEN": "开门", "CLOSED": "去不了", "UNKNOWN": "无法核验"}


def explain(log: list[dict]) -> list[dict]:
    names = _place_names(log)
    return [
        {
            "by": "model" if entry["tool"] in MODEL_STEPS else "code",
            "what": _what(entry, names),
            "ms": entry["ms"],
        }
        for entry in log
    ]


def _what(entry: dict, names: dict[str, str]) -> str:
    asked, got = entry["input"], entry["output"]
    match entry["tool"]:
        case "extract":
            count = sum(len(day["stops"]) for day in got["days"])
            beforehand = "（样例，事先抄好的）" if entry.get("ready") else ""
            return f"把行程抄成表格，抄出 {count} 站{beforehand}"
        case "resolve_poi":
            count = len(got["candidates"])
            found = {"MATCH": "认出来了", "NOT_FOUND": "没收录"}.get(
                got["status"], f"有 {count} 处同名"
            )
            return f"认名字「{asked['query']}」：{found}"
        case "is_open":
            place = names.get(asked["poi_id"], asked["poi_id"])
            return f"查 {place} {asked['date']}：{_STATUS[got['status']]}"
        case "check_day_plan":
            return (
                f"核 {asked['date']} 一整天，{len(asked['stops'])} 站，{len(got['issues'])} 个问题"
            )
        case "find_open_pois":
            return f"找 {asked['date']} 开着、可以换的景点：{len(got['open'])} 处"
        case "improve":
            edits = got.get("edits")
            return f"交改动单，{len(edits) if isinstance(edits, list) else 0} 条"
    return entry["tool"]


def _place_names(log: list[dict]) -> dict[str, str]:
    """景点编号对应的中文名，从查过的结果里收集。"""
    names = {}
    for entry in log:
        for hit in entry["output"].get("candidates", []):
            names[hit["poi_id"]] = hit["name_zh"]
    return names
