"""The SQL file that loads the records into D1 for one user.

It does what src/store.js does for a push: one step of the user's rev, then one upsert per
record that wins only when its `updatedAt` is newer. The records keep one fixed `updatedAt`, so
a second run changes nothing, and an edit made in the app after the import is never undone.
"""
import json
import re

TABLES = ("exercises", "routines", "sessions")
USER_ID = re.compile(r"[A-Za-z0-9._:@-]{1,200}")


def to_sql(records, user_id):
    if not USER_ID.fullmatch(user_id):
        raise ValueError("the user id has characters that an Access id never has")
    lines = [f"INSERT INTO user_revs (user_id, rev) VALUES ({_text(user_id)}, 1) "
             "ON CONFLICT (user_id) DO UPDATE SET rev = rev + 1;"]
    for table in TABLES:
        for record in records[table]:
            lines.append(_upsert(table, user_id, record))
    return "\n".join(lines) + "\n"


def _upsert(table, user_id, record):
    data = json.dumps(record, ensure_ascii=False, separators=(",", ":"))
    return (f"INSERT INTO {table} (user_id, id, updated_at, deleted, rev, data) VALUES ("
            f"{_text(user_id)}, {_text(record['id'])}, {_text(record['updatedAt'])}, {1 if record['deleted'] else 0}, "
            f"(SELECT rev FROM user_revs WHERE user_id = {_text(user_id)}), {_text(data)}) "
            f"ON CONFLICT (user_id, id) DO UPDATE SET updated_at = excluded.updated_at, deleted = excluded.deleted, "
            f"rev = excluded.rev, data = excluded.data WHERE excluded.updated_at > {table}.updated_at;")


def _text(value):
    return "'" + str(value).replace("'", "''") + "'"
