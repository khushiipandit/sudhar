import sys    # Node.js se arguments lene ke liye
import joblib   # model.pkl load karne ke liye
import pandas as pd   # input ko DataFrame me convert karne ke liye

# Loading the trained model -> Ye disk par saved model ko RAM me load kar raha hai.
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "model.pkl")

model = joblib.load(MODEL_PATH)
# Read command-line arguments

coal = float(sys.argv[1])
diesel = float(sys.argv[2])
electricity = float(sys.argv[3])

# Create input DataFrame

input_data = pd.DataFrame(
    [[coal, diesel, electricity]],
    columns=[
        "coal_extracted_tons",
        "diesel_used_liters",
        "electricity_kwh"
    ]
)

# Make Prediction

prediction = model.predict(input_data)  # returns list/array

# Print Prediction

print(round(prediction[0], 2))