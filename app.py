from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
import pandas as pd
import numpy as np
import pickle
import os
from sklearn.svm import SVC
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.naive_bayes import GaussianNB
from sklearn.metrics import accuracy_score, confusion_matrix, classification_report
from sklearn import metrics

app = Flask(__name__)
CORS(app)

# --- UNIVERSAL PATH CONFIGURATION ---
# 1. Get the absolute path to the folder containing app.py
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# 2. Build cross-platform paths inside the 'Data' folder
DATA_PATH = os.path.join(BASE_DIR, 'Data', 'parkinsons.data')
MODEL_PATH = os.path.join(BASE_DIR, 'Data', 'deploy_SVM.pkl')
# -------------------------------------

model = None
feature_columns = None


def train_and_save_model():
    """Train the SVM model and save it, along with feature columns."""
    global model, feature_columns

    df = pd.read_csv(DATA_PATH)
    df.drop(['name'], axis=1, inplace=True)

    X = df.drop(labels=['status'], axis=1)
    Y = df['status']

    feature_columns = list(X.columns)

    X_train, X_test, Y_train, Y_test = train_test_split(X, Y, test_size=0.2, random_state=40)

    svm = SVC(kernel='linear', probability=True)
    svm.fit(X_train, Y_train)

    # Automatically create the Data directory if it doesn't exist yet
    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)

    pickle.dump({'model': svm, 'features': feature_columns}, open(MODEL_PATH, 'wb'))
    model = svm

    return svm, X_train, X_test, Y_train, Y_test, feature_columns


def load_model():
    global model, feature_columns
    if os.path.exists(MODEL_PATH):
        data = pickle.load(open(MODEL_PATH, 'rb'))
        model = data['model']
        feature_columns = data['features']
    else:
        train_and_save_model()


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/predict', methods=['POST'])
def predict():
    try:
        load_model()
        data = request.get_json()
        input_df = pd.DataFrame([data], columns=feature_columns)
        prediction = model.predict(input_df)[0]
        probability = model.predict_proba(input_df)[0]

        return jsonify({
            'prediction': int(prediction),
            'label': "Parkinson's Detected" if prediction == 1 else "Healthy",
            'confidence': round(float(max(probability)) * 100, 2),
            'probability_healthy': round(float(probability[0]) * 100, 2),
            'probability_parkinsons': round(float(probability[1]) * 100, 2)
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/model-comparison', methods=['GET'])
def model_comparison():
    try:
        df = pd.read_csv(DATA_PATH)
        df.drop(['name'], axis=1, inplace=True)
        X = df.drop(labels=['status'], axis=1)
        Y = df['status']
        X_train, X_test, Y_train, Y_test = train_test_split(X, Y, test_size=0.2, random_state=40)

        results = []

        models = {
            'Logistic Regression': LogisticRegression(max_iter=1000),
            'Random Forest': RandomForestClassifier(),
            'Decision Tree': DecisionTreeClassifier(),
            'Naive Bayes': GaussianNB(),
            'KNN': KNeighborsClassifier(),
            'SVM (Linear)': SVC(kernel='linear'),
        }

        for name, m in models.items():
            m.fit(X_train, Y_train)
            train_acc = round(accuracy_score(Y_train, m.predict(X_train)) * 100, 2)
            test_acc = round(accuracy_score(Y_test, m.predict(X_test)) * 100, 2)
            kappa = round(metrics.cohen_kappa_score(Y_test, m.predict(X_test)), 4)
            results.append({
                'model': name,
                'train_accuracy': train_acc,
                'test_accuracy': test_acc,
                'kappa_score': kappa
            })

        return jsonify({'models': results})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/dataset-stats', methods=['GET'])
def dataset_stats():
    try:
        df = pd.read_csv(DATA_PATH)
        total = len(df)
        parkinsons = int(df['status'].sum())
        healthy = total - parkinsons

        feature_stats = []
        for col in ['NHR', 'HNR', 'RPDE', 'MDVP:Fo(Hz)', 'DFA']:
            if col in df.columns:
                feature_stats.append({
                    'feature': col,
                    'healthy_mean': round(df[df['status'] == 0][col].mean(), 4),
                    'parkinsons_mean': round(df[df['status'] == 1][col].mean(), 4)
                })

        return jsonify({
            'total': total,
            'parkinsons': parkinsons,
            'healthy': healthy,
            'features': feature_stats
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/feature-columns', methods=['GET'])
def get_feature_columns():
    try:
        load_model()
        return jsonify({'features': feature_columns})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    load_model()
    app.run(debug=True, port=5000)