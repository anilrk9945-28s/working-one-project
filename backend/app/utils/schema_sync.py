from sqlalchemy import inspect, text
from app.extensions import db


def ensure_schema_columns() -> None:
    """Safely add newly introduced columns on existing databases without dropping data."""
    engine = db.engine
    inspector = inspect(engine)
    dialect = engine.dialect.name
    json_type = "JSONB" if dialect == "postgresql" else "JSON"

    table_additions: dict[str, list[tuple[str, str]]] = {
        "student_profiles": [
            ("non_technical_skills", f"{json_type} NOT NULL DEFAULT '[]'" if dialect == "postgresql" else "TEXT"),
            ("hobbies", f"{json_type} NOT NULL DEFAULT '[]'" if dialect == "postgresql" else "TEXT"),
            ("career_goals", "TEXT"),
            ("preferred_activities", f"{json_type} NOT NULL DEFAULT '[]'" if dialect == "postgresql" else "TEXT"),
            ("experience_level", "VARCHAR(40) NOT NULL DEFAULT 'Beginner'"),
            ("privacy_settings", f"{json_type} NOT NULL DEFAULT '{{}}'" if dialect == "postgresql" else "TEXT"),
        ],
        "opportunities": [
            ("coordinator_email", "VARCHAR(191)"),
        ],
    }

    existing_tables = set(inspector.get_table_names())
    with engine.begin() as conn:
        for table_name, columns in table_additions.items():
            if table_name not in existing_tables:
                continue
            existing_cols = {col["name"] for col in inspector.get_columns(table_name)}
            for col_name, col_def in columns:
                if col_name in existing_cols:
                    continue
                if dialect == "mysql" and col_def.startswith("JSON"):
                    col_def_sql = "JSON NULL"
                elif dialect == "sqlite" and "TEXT" in col_def:
                    col_def_sql = "TEXT"
                else:
                    col_def_sql = col_def
                conn.execute(
                    text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def_sql}")
                )
