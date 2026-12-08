import argparse
import csv
import sqlite3
from collections import defaultdict
from contextlib import closing
from pathlib import Path

from entities.Human import Human
from entities.Nationality import Nationality


OUTPUT_CSV = "nationality_list.csv"
DB_PATH = "birdview.db"


def log_results(w, id, name, message):
    w.writerow([id, name, message])
    print(f"🎨 {name} ({id}) result: {message}")

def list_nationalities():

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute(
        """SELECT id, name
        FROM nationalities;"""
    )

    results = cursor.fetchall()
    rows = [dict(row) for row in results]

    with open(OUTPUT_CSV, mode="w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["id", "name", "migration_id"])

        for row in rows:
            
            id = row["id"]
            nation = Nationality(id=id, cursor=cursor, w=writer)
            if nation.id is not None:
                log_results(writer, id, nation.name, "")
                continue

            
            

        conn.close()


def read_nationality_mapping(file_path, nationality_names):
    ids_by_name = defaultdict(list)
    for nationality_id, name in nationality_names.items():
        ids_by_name[name].append(nationality_id)

    mapping = {}
    with open(file_path, newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file, strict=True)
        if not {"name", "migration_id"}.issubset(reader.fieldnames or []):
            raise ValueError("CSV must have name and migration_id columns.")

        for row in reader:
            line = reader.line_num
            if None in row or None in row.values():
                raise ValueError(f"CSV line {line}: unexpected number of columns.")

            migration_id = row["migration_id"].strip()
            if not migration_id:
                continue

            name = row["name"]
            source_id_text = row.get("id", "").strip()
            if source_id_text:
                if not source_id_text.isascii() or not source_id_text.isdecimal():
                    raise ValueError(f"CSV line {line}: invalid source id {source_id_text!r}.")
                source_id = int(source_id_text)
                if source_id not in nationality_names or nationality_names[source_id] != name:
                    raise ValueError(f"CSV line {line}: source id {source_id} does not match {name!r}.")
            else:
                matches = ids_by_name[name]
                if len(matches) != 1:
                    raise ValueError(f"CSV line {line}: expected one nationality named {name!r}.")
                source_id = matches[0]

            if not migration_id.isascii() or not migration_id.isdecimal():
                raise ValueError(f"CSV line {line}: invalid migration_id {migration_id!r}.")
            target_id = int(migration_id)
            if target_id not in nationality_names:
                raise ValueError(f"CSV line {line}: migration_id {target_id} does not exist.")
            if source_id in mapping:
                raise ValueError(f"CSV line {line}: duplicate source id {source_id} ({name}).")

            mapping[source_id] = target_id

    changes = {source: target for source, target in mapping.items() if source != target}
    for source, target in changes.items():
        if target in changes:
            raise ValueError(
                f"Chained mapping: {source} maps to {target}, which maps to {changes[target]}. "
                "Use the final target directly."
            )

    return changes


def load_nationalities_mapping(file_path, *, apply=False):
    db_path = Path(__file__).resolve().parent / DB_PATH
    mode = "rw" if apply else "ro"
    with closing(sqlite3.connect(f"{db_path.as_uri()}?mode={mode}", uri=True)) as conn, conn:
        if apply:
            conn.execute("PRAGMA foreign_keys = ON")
            conn.execute("BEGIN IMMEDIATE")
        else:
            conn.execute("BEGIN")

        nationality_names = dict(conn.execute("SELECT id, name FROM nationalities"))
        mapping = read_nationality_mapping(file_path, nationality_names)
        counts = dict(
            conn.execute("SELECT nationality_id, COUNT(*) FROM humans GROUP BY nationality_id")
        )

        if apply and mapping:
            conn.execute(
                """CREATE TEMP TABLE nationality_migration (
                    source_id INTEGER PRIMARY KEY,
                    target_id INTEGER NOT NULL
                )"""
            )
            conn.executemany("INSERT INTO nationality_migration VALUES (?, ?)", mapping.items())
            conn.execute(
                """UPDATE humans
                SET nationality_id = migration.target_id
                FROM nationality_migration AS migration
                WHERE humans.nationality_id = migration.source_id"""
            )

    for source_id, target_id in mapping.items():
        print(
            f"{nationality_names[source_id]} ({source_id}) -> "
            f"{nationality_names[target_id]} ({target_id}): {counts.get(source_id, 0)} people"
        )
    total = sum(counts.get(source_id, 0) for source_id in mapping)
    print(f"{'Applied' if apply else 'Preview'}: {len(mapping)} mappings, {total} people.")


def delete_nationalities_unused():

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute(
        """SELECT id, name
        FROM nationalities;"""
    )
    results = cursor.fetchall()
    nationality_rows = [dict(row) for row in results]

    with open(OUTPUT_CSV, mode="w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["id", "name", "migration_id"])
   
        for nationality_row in nationality_rows:
            id = nationality_row["id"]
            name = nationality_row["name"]

            cursor.execute(
                """SELECT id, name
                FROM humans 
                WHERE nationality_id == ?;""", (id,)
            )
            results = cursor.fetchall()
            human_rows = [dict(row) for row in results]
            if not human_rows:
                log_results(writer, id, name, "❌ Human with this nationality not found")
                cursor.execute(
                    """DELETE FROM nationalities
                    WHERE id == ?;""", (id,)
                )   
                continue
            
        conn.commit()

        
    conn.close()


def filter_nationality():

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute(
        """SELECT id,name 
        FROM humans 
        WHERE nationality_id=431 AND description IS NOT NULL AND description != '';"""
    )

    results = cursor.fetchall()
    rows = [dict(row) for row in results]

    with open(OUTPUT_CSV, mode="w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["id", "name", "Result"])

        for row in rows:
            
            id = row["id"]
            human = Human(id=id, cursor=cursor, w=writer)
            if human.id is not None:
                print("Human:", human.id, human.name)
                print("description:", human.description)
                words_in_desc = human.description.split(" ")
                print("list:", words_in_desc)
                for word in words_in_desc:
                    nationality = Nationality(name=word, cursor=cursor, w=writer)
                    if nationality.id is not None:
                        log_results(writer, id, human.name, nationality.name)
                        human.update({"nationality_id":nationality.id})
                        continue
        conn.commit()
        conn.close()


def update_parents_nationality():

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute(
        """SELECT h.id AS id, h.name AS name, hh.human_id AS monad_id 
        FROM humans AS h
        INNER JOIN human_human AS hh ON hh.related_human_id = h.id
        WHERE h.nationality_id=376 AND h.description IS NOT NULL AND h.description != '' AND hh.relationship_type_id=4;"""
    )

    results = cursor.fetchall()
    rows = [dict(row) for row in results]

    with open(OUTPUT_CSV, mode="w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["id", "name", "Result"])

        for row in rows:
            
            id = row["id"]
            monad_id = row["monad_id"]
            human = Human(id=id, cursor=cursor, w=writer)
            if human.id is not None:
                print("Human:", human.id, human.name)
                monad = Human(id=monad_id, cursor=cursor, w=writer)
                
                log_results(writer, id, monad.name, monad.nationality_id)
                if monad.nationality_id !=376:
                    human.update({"nationality_id":monad.nationality_id})

        conn.commit()
        conn.close()



if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="List nationalities or preview a nationality migration.")
    parser.add_argument(
        "--mapping",
        nargs="?",
        type=Path,
        const=Path(__file__).resolve().parent / "data" / "migrate.csv",
        metavar="CSV",
        help="Preview a mapping CSV (default: data/migrate.csv when no path is supplied).",
    )
    parser.add_argument("--apply", action="store_true", help="Apply the validated mapping to the database.")
    args = parser.parse_args()

    if args.mapping is None:
        if args.apply:
            parser.error("--apply requires --mapping")
        list_nationalities()
    else:
        try:
            load_nationalities_mapping(args.mapping, apply=args.apply)
        except (OSError, ValueError, csv.Error, sqlite3.Error) as error:
            parser.exit(1, f"Migration failed: {error}\n")
