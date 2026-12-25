# Huan luyen cay quyet dinh (nhiet do + do am) va xuat ra weather_model.h
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

df = pd.read_csv("weather_classification_data.csv")  # file tai tu Kaggle
df = df[df["Weather Type"] != "Snowy"]               # bo lop tuyet

X = df[["Temperature", "Humidity"]].values
y = df["Weather Type"].values
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y)

clf = DecisionTreeClassifier(max_depth=5, min_samples_leaf=20, random_state=42)
clf.fit(X_train, y_train)
print(f"Do chinh xac tren tap test: {clf.score(X_test, y_test):.1%}")

tree = clf.tree_

def to_cpp(node=0, indent="  "):
    if tree.children_left[node] == -1:  # nut la
        label = clf.classes_[tree.value[node][0].argmax()]
        return f'{indent}return "{label}";\n'
    name = ["t", "h"][tree.feature[node]]
    return (f"{indent}if ({name} <= {tree.threshold[node]:.4f}f) {{\n"
            + to_cpp(tree.children_left[node], indent + "  ")
            + f"{indent}}} else {{\n"
            + to_cpp(tree.children_right[node], indent + "  ")
            + f"{indent}}}\n")

with open("weather_model.h", "w") as f:
    f.write("#pragma once\n\ninline const char* predictWeather(float t, float h) {\n"
            + to_cpp() + "}\n")
print("Da tao weather_model.h")
