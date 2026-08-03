import pandas as pd
import psycopg2
from pathlib import Path

# ---------- Configuration ----------

DATASET_PATH = Path(__file__).parent / "dataset.csv"

# ---------- Step 1 : Read Raw Dataset ----------

def read_data():
    print("\nReading raw dataset...")

    df = pd.read_csv(DATASET_PATH)

    print(f"Dataset loaded successfully.")
    print(f"Rows : {len(df)}")
    print(f"Columns : {len(df.columns)}")

    return df

# ---------- Step 2 : Clean Dataset ----------

def clean_data(df):
    print("\nCleaning dataset...")

    original_rows = len(df)

    # Remove completely empty rows
    df = df.dropna(how="all")

    # Remove duplicate rows
    df = df.drop_duplicates()

    # Remove leading/trailing spaces from column names
    df.columns = df.columns.str.strip()

    cleaned_rows = len(df)

    print(f"Original Rows : {original_rows}")
    print(f"Rows After Cleaning : {cleaned_rows}")

    return df

# ---------- Step 3 : Validate Dataset ----------

def validate_data(df):
    print("Validating dataset...")

    # 1. Required columns
    required_columns = [
        "entry_date",
        "mine_id",
        "coal_extracted_tons",
        "diesel_used_liters",
        "electricity_kwh",
        "calculated_footprint_tco2e",
    ]
    missing_columns = [col for col in required_columns if col not in df.columns]
    if missing_columns:
        raise ValueError(f"Missing columns: {missing_columns}")

    # 2. Missing values
    missing_counts = df.isnull().sum()
    if missing_counts.any():
        print(missing_counts[missing_counts > 0])
        raise ValueError("Dataset contains missing values.")
    else:
        print("No missing values found.")

    # 3. Numeric conversion
    numeric_columns = [
        "coal_extracted_tons",
        "diesel_used_liters",
        "electricity_kwh",
        "calculated_footprint_tco2e",
    ]
    for col in numeric_columns:
        converted = pd.to_numeric(df[col], errors="coerce")
        if converted.isnull().any():
            raise ValueError(f"Invalid numeric data in column: {col}")
        df[col] = converted

    # 4. Negative values
    for col in numeric_columns:
        if (df[col] < 0).any():
            raise ValueError(f"Negative values detected in column: {col}")
    print("Numeric validation passed.")

    # 5. Date validation
    converted_dates = pd.to_datetime(df["entry_date"], errors="coerce")
    if converted_dates.isnull().any():
        raise ValueError("Invalid dates found.")
    print("Date validation passed.")

    print("Dataset validation completed successfully.")
    return df

# ---------- Step 4 : Transform Dataset ----------

def transform_data(df):
    print("Transforming dataset...")

    df = df.copy()

    df["total_energy_consumption"] = df["diesel_used_liters"] + df["electricity_kwh"]

    df["carbon_per_ton"] = df.apply(
        lambda row: round(row["calculated_footprint_tco2e"] / row["coal_extracted_tons"], 6)
        if row["coal_extracted_tons"] != 0 else 0,
        axis=1,
    )

    print("Transformation completed.")
    print(df[["mine_id", "coal_extracted_tons", "total_energy_consumption", "carbon_per_ton"]].head())

    return df

# ---------- Step 5 : Load to Staging ----------

def load_to_staging(df):
    print("Loading data into entries_staging...")

    conn = psycopg2.connect(
        host="localhost",
        database="sudhar",
        user="postgres",
        password="sudhar123",
        port=5432,
    )
    cur = conn.cursor()
    try:
        cur.execute("TRUNCATE TABLE entries_staging;")

        records = [
            (
                row["mine_id"],
                row["entry_date"],
                row["coal_extracted_tons"],
                row["diesel_used_liters"],
                row["electricity_kwh"],
                row["calculated_footprint_tco2e"],
            )
            for _, row in df.iterrows()
        ]
        cur.executemany(
            """
            INSERT INTO entries_staging
                (mine_id, entry_date, coal_extracted_tons,
                 diesel_used_liters, electricity_kwh, calculated_footprint_tco2e)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            records,
        )

        conn.commit()
        print(f"Loaded {len(records)} records into entries_staging.")

    finally:
        cur.close()
        conn.close()

# ---------- Step 6 : Promote to Production ----------

def promote_to_production():
    print("Promoting validated records...")

    conn = psycopg2.connect(
        host="localhost",
        database="sudhar",
        user="postgres",
        password="sudhar123",
        port=5432,
    )
    cur = conn.cursor()

    try:
        # Fetch all PENDING staging rows
        cur.execute(
            """
            SELECT
                staging_id,
                mine_id,
                entry_date,
                coal_extracted_tons,
                diesel_used_liters,
                electricity_kwh,
                calculated_footprint_tco2e,
                created_at
            FROM entries_staging
            WHERE ingestion_status = 'PENDING'
            """
        )
        pending_rows = cur.fetchall()

        if not pending_rows:
            print("No PENDING records found in entries_staging. Nothing to promote.")
            return

        # Resolve one valid worker_id per mine_id to satisfy the NOT NULL FK constraint.
        # entries_staging has no worker_id (CSV export omits it), so we pick the
        # first registered worker for each mine — identical strategy to generateHistoricalData.js.
        cur.execute("SELECT mine_id, MIN(worker_id) AS worker_id FROM workers GROUP BY mine_id")
        worker_map = {row[0]: row[1] for row in cur.fetchall()}

        promoted_ids = []

        for row in pending_rows:
            (
                staging_id,
                mine_id,
                entry_date,
                coal_extracted_tons,
                diesel_used_liters,
                electricity_kwh,
                calculated_footprint_tco2e,
                created_at,
            ) = row

            worker_id = worker_map.get(mine_id)
            if worker_id is None:
                print(f"  Skipping staging_id={staging_id}: no worker found for mine_id={mine_id}")
                continue

            cur.execute(
                """
                INSERT INTO entries
                    (worker_id, mine_id, entry_date,
                     coal_extracted_tons, diesel_used_liters,
                     electricity_kwh, calculated_footprint_tco2e,
                     created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT ON CONSTRAINT unique_entry_record
DO NOTHING
                """,
                (
                    worker_id,
                    mine_id,
                    entry_date,
                    coal_extracted_tons,
                    diesel_used_liters,
                    electricity_kwh,
                    calculated_footprint_tco2e,
                    created_at,
                ),
            )
            
            promoted_ids.append(staging_id)
        print(f"Promoted {len(promoted_ids)} records.")

        # Mark only the successfully promoted rows as PROMOTED
        if promoted_ids:
            cur.execute(
                "UPDATE entries_staging SET ingestion_status = 'PROMOTED' WHERE staging_id = ANY(%s)",
                (promoted_ids,),
            )
            print(f"Marked {len(promoted_ids)} staging rows as PROMOTED.")

        conn.commit()

    except Exception:
        conn.rollback()
        raise

    finally:
        cur.close()
        conn.close()

# ---------- Step 1 : Read Raw Dataset ----------

if __name__ == "__main__":
    data = read_data()
    data = clean_data(data)
    validated_data = validate_data(data)
    transformed_data = transform_data(validated_data)
    load_to_staging(transformed_data)
    promote_to_production()

    print("\nPipeline completed successfully.")