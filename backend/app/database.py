import sqlite3
from contextlib import contextmanager
from typing import Iterator
from .config import DB_PATH


def init_db() -> None:
    with get_db() as conn:
        conn.executescript(
            """
            PRAGMA journal_mode=WAL;
            PRAGMA foreign_keys=ON;

            CREATE TABLE IF NOT EXISTS papers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                subject TEXT NOT NULL DEFAULT '数学',
                image_path TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS mistakes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                paper_id INTEGER,
                subject TEXT NOT NULL DEFAULT '数学',
                grade TEXT NOT NULL DEFAULT '',
                question_md TEXT NOT NULL,
                figure_paths TEXT NOT NULL DEFAULT '[]',
                source_image_path TEXT NOT NULL DEFAULT '',
                student_answer TEXT NOT NULL DEFAULT '',
                correct_answer TEXT NOT NULL DEFAULT '',
                analysis_md TEXT NOT NULL DEFAULT '',
                error_reason TEXT NOT NULL DEFAULT '思路卡壳',
                knowledge_tags TEXT NOT NULL DEFAULT '[]',
                mastery_level INTEGER NOT NULL DEFAULT 0,
                review_count INTEGER NOT NULL DEFAULT 0,
                next_review_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS generated_questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source_mistake_id INTEGER NOT NULL,
                subject TEXT NOT NULL,
                difficulty TEXT NOT NULL DEFAULT 'same',
                variant_type TEXT NOT NULL DEFAULT 'similar',
                question_md TEXT NOT NULL,
                figure_svg TEXT NOT NULL DEFAULT '',
                figure_path TEXT NOT NULL DEFAULT '',
                answer_md TEXT NOT NULL DEFAULT '',
                analysis_md TEXT NOT NULL DEFAULT '',
                verified INTEGER NOT NULL DEFAULT 0,
                verify_note TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                FOREIGN KEY (source_mistake_id) REFERENCES mistakes(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS worksheets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                items_json TEXT NOT NULL DEFAULT '[]',
                include_answer INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );
            """
        )


@contextmanager
def get_db() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
