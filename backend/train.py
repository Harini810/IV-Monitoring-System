import os
import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, IsolationForest
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, r2_score


def generate_synthetic_data(size: int = 2500, seed: int = 42):
    rng = np.random.default_rng(seed)
    # Build realistic regimes for infusion patterns:
    # - Normal infusion (majority)
    # - Slower drops near low bag volume
    # - High-flow adjustment periods
    modes = rng.choice(["normal", "low-volume", "high-flow"], p=[0.65, 0.2, 0.15], size=size)

    iv_level = np.empty(size)
    drip_rate = np.empty(size)

    normal_idx = modes == "normal"
    low_idx = modes == "low-volume"
    high_idx = modes == "high-flow"

    iv_level[normal_idx] = rng.uniform(35.0, 100.0, size=normal_idx.sum())
    drip_rate[normal_idx] = rng.uniform(4.0, 8.0, size=normal_idx.sum())

    iv_level[low_idx] = rng.uniform(5.0, 35.0, size=low_idx.sum())
    drip_rate[low_idx] = rng.uniform(2.0, 5.5, size=low_idx.sum())

    iv_level[high_idx] = rng.uniform(40.0, 100.0, size=high_idx.sum())
    drip_rate[high_idx] = rng.uniform(6.5, 10.0, size=high_idx.sum())

    # Remaining time baseline plus mild non-linear behavior and sensor noise.
    base_remaining_time = iv_level / drip_rate
    non_linear_term = 0.03 * np.sqrt(np.clip(iv_level, 0.0, None))
    noise = rng.normal(loc=0.0, scale=0.55, size=size)
    remaining_time = np.clip(base_remaining_time + non_linear_term + noise, 0.0, None)

    features = np.column_stack((iv_level, drip_rate))
    return features, remaining_time


def train_and_save_model(
    model_path: str = "model.pkl", anomaly_model_path: str = "anomaly_model.pkl"
):
    x, y = generate_synthetic_data()
    x_train, x_test, y_train, y_test = train_test_split(
        x, y, test_size=0.2, random_state=42
    )

    model = GradientBoostingRegressor(random_state=42)
    model.fit(x_train, y_train)

    predictions = model.predict(x_test)
    mae = mean_absolute_error(y_test, predictions)
    r2 = r2_score(y_test, predictions)
    print(f"Model trained. Test MAE: {mae:.3f} | R2: {r2:.3f}")

    output_path = os.path.join(os.path.dirname(__file__), model_path)
    joblib.dump(model, output_path)
    print(f"Saved model to: {output_path}")

    isolation_forest = IsolationForest(
        contamination=0.05, random_state=42, n_estimators=200
    )
    isolation_forest.fit(x)
    anomaly_path = os.path.join(os.path.dirname(__file__), anomaly_model_path)
    joblib.dump(isolation_forest, anomaly_path)
    print(f"Saved anomaly model to: {anomaly_path}")


if __name__ == "__main__":
    train_and_save_model()
