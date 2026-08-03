import pandas as pd # CSV read karega.
import joblib # Model ko save karega.

from sklearn.model_selection import train_test_split  #Data ko do parts me divide karega.
from sklearn.ensemble import RandomForestRegressor   #Ye hamara ML algorithm hai jo seekhega.
from sklearn.metrics import mean_absolute_error  #Prediction kitni accurate hai batayega.

# Load dataset will check if csv is read correctly and then will print first 5 rows
df = pd.read_csv("dataset.csv")

print(df.head())

# Input Features (X)
X = df[
    [
        "coal_extracted_tons",
        "diesel_used_liters",
        "electricity_kwh",
    ]
]
# Target Value (y)
y = df["calculated_footprint_tco2e"]

print("\nFeatures:")
print(X.head())

print("\nTarget:")
print(y.head())

# Split dataset into Training and Testing data

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42   # It ensures reproducible results
)

print("\nTraining Samples :", len(X_train))
print("Testing Samples  :", len(X_test))

# Create Random Forest Model

model = RandomForestRegressor(
    n_estimators=100,  # The model uses 100 decision trees and averages their predictions
    random_state=42
)

# Train the Model

print("\nTraining model...")

model.fit(X_train, y_train)  # The learning happens during this step.

print("Model training completed!")

# Make Predictions

predictions = model.predict(X_test)

# Evaluate Model

mae = mean_absolute_error(y_test, predictions)

print("\nModel Evaluation")
print("----------------")
print(f"Mean Absolute Error (MAE): {mae:.2f} tCO2e")

# Save Model

joblib.dump(model, "model.pkl")

print("\nModel saved successfully as model.pkl")