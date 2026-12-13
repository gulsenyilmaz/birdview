import csv
import re
import sqlite3
from contextlib import closing

from entities.Human import Human
from dataparsers.HumanFromWikidata import HumanFromWikidata


OUTPUT_CSV = "life_in_uk_humans.csv"
DB_PATH = "birdview.db"
LIFE_IN_UK_COLLECTION_ID = 9


def log_results(w, source_id, name, qid, is_human):
    w.writerow([source_id, name, qid,is_human])
    print(f"🎨 {source_id}, {name}, {qid}, {is_human}")

def add_humans(file_path):
    with (
        closing(sqlite3.connect(DB_PATH)) as conn,
        open(file_path, newline="", encoding="utf-8-sig") as input_file,
    ):
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        cursor = conn.cursor()
        reader = csv.DictReader(input_file)
        required_columns = {"record_id", "type", "title", "qid", "scope_reference_url"}
        missing_columns = required_columns.difference(reader.fieldnames or [])
        if missing_columns:
            raise ValueError(f"Missing CSV columns: {', '.join(sorted(missing_columns))}")

        with open(OUTPUT_CSV, "w", newline="", encoding="utf-8") as output_file:
            writer = csv.writer(output_file)
            writer.writerow(["human_id", "name", "qid", "type", "record_id", "status", "error"])

            for row in reader:
                record_type = (row["type"] or "").strip()
                if record_type != "person":
                    continue

                name = row["title"]
                qid = (row["qid"] or "").strip()
                record_id = (row["record_id"] or "").strip()
                url = (row["scope_reference_url"] or "").strip() or None

                if not qid:
                    writer.writerow(["", name, qid, record_type, record_id, "skipped", "Missing QID"])
                    continue

                try:
                    if not re.fullmatch(r"Q[1-9][0-9]*", qid):
                        raise ValueError("Invalid QID")
                    if not record_id:
                        raise ValueError("Missing record_id")

                    with conn:
                        human = Human(qid=qid, cursor=cursor)
                        if human.id is None:
                            human.save_from_wikidata(qid)
                        if human.id is None:
                            raise RuntimeError("Wikidata import produced no human record")

                        human.add_collection(LIFE_IN_UK_COLLECTION_ID, record_id, url=url)
                        membership = cursor.execute(
                            """
                            SELECT 1 FROM human_collection
                            WHERE human_id = ? AND collection_id = ?
                              AND source_id = ? AND url IS ?
                            """,
                            (human.id, LIFE_IN_UK_COLLECTION_ID, record_id, url),
                        ).fetchone()
                        if membership is None:
                            raise RuntimeError("Collection membership was not saved")
                except Exception as error:
                    writer.writerow(["", name, qid, record_type, record_id, "error", str(error)])
                    continue

                writer.writerow([human.id, human.name, qid, record_type, record_id, "saved", ""])

def add_human(p_qid, p_record_id, p_url=None):
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        cursor = conn.cursor()

        qid = p_qid.strip()
        record_id = p_record_id.strip()
        url = (p_url or "").strip() or None

        try:
            if not re.fullmatch(r"Q[1-9][0-9]*", qid):
                raise ValueError("Invalid QID")
            if not record_id:
                raise ValueError("Missing record_id")

            with conn:
                human = Human(qid=qid, cursor=cursor)
                if human.id is None:
                    human.save_from_wikidata(qid)
                if human.id is None:
                    raise RuntimeError("Wikidata import produced no human record")

                human.add_collection(LIFE_IN_UK_COLLECTION_ID, record_id, url=url)
                membership = cursor.execute(
                    """
                    SELECT 1 FROM human_collection
                    WHERE human_id = ? AND collection_id = ?
                    AND source_id = ? AND url IS ?
                    """,
                    (human.id, LIFE_IN_UK_COLLECTION_ID, record_id, url),
                ).fetchone()
                if membership is None:
                    raise RuntimeError("Collection membership was not saved")
        except Exception as error:
            print(f"Error adding human: {error}")
        finally:
            conn.close()

        


def delete_human(human_id):

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    cursor = conn.cursor()

    with open(OUTPUT_CSV, mode="w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["id", "name", "Result"])

        human = Human(id=human_id, cursor=cursor, w=writer)

        human.delete()
        conn.commit()
    conn.close()

def add_to_collection(human_id, collection_id, constituent_id):

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    cursor = conn.cursor()

    with open(OUTPUT_CSV, mode="w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["id", "name", "Result"])

        human = Human(id=human_id, cursor=cursor, w=writer)

        human.add_collection(collection_id, constituent_id)  
        conn.commit()

    conn.close()


def add_relatives(qid):

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    cursor = conn.cursor()

    with open(OUTPUT_CSV, mode="w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["id", "name", "Result"])

        human = Human(qid=qid, cursor=cursor, w=writer)
        print(human.name, human.id)

        if human.id is None:
            log_results(writer, qid,"", "There is no human")
        
        human_wiki_entity = HumanFromWikidata(qid)
        print(human_wiki_entity.relatives)
        human.update_relatives(human_wiki_entity.relatives)  
        conn.commit()

    conn.close()

if __name__ == "__main__":
    

    # add_humans("data/life-in-the-uk-history.csv")
    add_human("Q43399","st-andrew", p_url="https://storage.googleapis.com/britizen-public/static/study-guide/document.pdf#page=16")
    

