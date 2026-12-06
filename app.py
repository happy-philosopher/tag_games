# -*- coding: utf-8 -*-
"""Пятнашки — серверная версия на Flask.

Запуск:
    pip install flask
    python app.py
Открыть в браузере: http://127.0.0.1:5000
"""
import json
import os
import random
import time

from flask import Flask, jsonify, render_template, request

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SCORES_FILE = os.path.join(BASE_DIR, "records.json")
MAX_ROWS = 15          # сколько рекордов храним в таблице
BOARD_SIZE = 4         # размер поля 4x4, фишки 1..15
SHUFFLE_STEPS = 100    # длина перемешивания (меньше — быстрее решается демо)

app = Flask(__name__)


# ---------- Хранение рекордов ----------

def load_scores():
    try:
        with open(SCORES_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def save_scores(scores):
    with open(SCORES_FILE, "w", encoding="utf-8") as f:
        json.dump(scores, f, ensure_ascii=False, indent=2)


def add_score(name, moves, seconds):
    """Добавляет результат, если он входит в топ MAX_ROWS."""
    name = (name or "").strip()[:25] or "Аноним"
    scores = load_scores()
    entry = {
        "name": name,
        "moves": int(moves),
        "time": int(seconds),
        "date": time.strftime("%d.%m.%Y %H:%M"),
    }
    scores.append(entry)
    # сортировка: сначала меньше ходов, при равенстве — меньше время
    scores.sort(key=lambda r: (r["moves"], r["time"]))
    scores = scores[:MAX_ROWS]
    save_scores(scores)
    return scores, entry in scores


def format_time(seconds):
    m, s = divmod(int(seconds), 60)
    return "{:02d}:{:02d}".format(m, s)


# ---------- Генерация решаемой позиции ----------

def shuffled_board():
    """Собирает позицию серией случайных легальных ходов от собранной.

    Возвращает пару: доска и «подсказка» — обратный путь пустой клетки,
    который гарантированно решает эту позицию (запасной вариант для демо).
    """
    board = list(range(1, BOARD_SIZE * BOARD_SIZE)) + [0]
    empty = BOARD_SIZE * BOARD_SIZE - 1

    def neighbors(idx):
        r, c = divmod(idx, BOARD_SIZE)
        for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE:
                yield nr * BOARD_SIZE + nc

    prev = -1
    path = [empty]
    for _ in range(SHUFFLE_STEPS):
        options = [n for n in neighbors(empty) if n != prev]
        prev = empty
        swap = random.choice(options)
        board[empty], board[swap] = board[swap], board[empty]
        empty = swap
        path.append(empty)
    return board, path[-2::-1]


# ---------- Маршруты ----------

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/board", methods=["GET"])
def api_board():
    board, hint = shuffled_board()
    return jsonify({"board": board, "hint": hint})


@app.route("/api/scores", methods=["GET", "POST"])
def api_scores():
    if request.method == "POST":
        data = request.get_json(silent=True) or {}
        name = str(data.get("name", ""))[:25]
        moves = data.get("moves")
        seconds = data.get("time")
        try:
            moves = int(moves)
            seconds = int(seconds)
        except (TypeError, ValueError):
            return jsonify({"error": "Некорректный результат"}), 400
        if moves <= 0 or seconds < 0:
            return jsonify({"error": "Некорректный результат"}), 400
        scores, made_it = add_score(name, moves, seconds)
    else:
        scores = load_scores()
        made_it = False
    for row in scores:
        row["time_str"] = format_time(row["time"])
    return jsonify({"scores": scores, "made_it": made_it})


if __name__ == "__main__":
    app.run(debug=True)
