from flask import Flask, render_template, request, jsonify
from flask_wtf import FlaskForm
from wtforms import StringField, PasswordField, SubmitField
from wtforms.validators import DataRequired, Length
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime
import sqlite3
import os
import secrets

app = Flask(__name__)


# Use absolute path for DB to avoid issues
DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'workout_data.db')

def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS workout_state (
        id INTEGER PRIMARY KEY, user_id INTEGER, week INTEGER, chest INTEGER, back INTEGER, shoulders INTEGER, arms INTEGER, legs INTEGER, core INTEGER,
        FOREIGN KEY(user_id) REFERENCES users(id)
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS workout_history (
        id INTEGER PRIMARY KEY, user_id INTEGER, muscle TEXT, sets INTEGER, timestamp TEXT,
        FOREIGN KEY(user_id) REFERENCES users(id)
    )''')
    conn.commit()
    conn.close()
from flask import session, redirect, url_for
app.secret_key = os.environ.get('SECRET_KEY') or secrets.token_urlsafe(32)
class LoginForm(FlaskForm):
    username = StringField('Username', validators=[DataRequired(), Length(min=3, max=32)])
    password = PasswordField('Password', validators=[DataRequired()])
    submit = SubmitField('Login')

class RegisterForm(FlaskForm):
    username = StringField('Username', validators=[DataRequired(), Length(min=3, max=32)])
    password = PasswordField('Password', validators=[DataRequired()])
    submit = SubmitField('Register')
def get_user_id():
    return session.get('user_id')

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    try:
        pw_hash = generate_password_hash(password)
        c.execute('INSERT INTO users (username, password) VALUES (?, ?)', (username, pw_hash))
        conn.commit()
        user_id = c.lastrowid
    except sqlite3.IntegrityError:
        user_id = None
    conn.close()
    return user_id

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('SELECT id, password FROM users WHERE username=?', (username,))
    row = c.fetchone()
    conn.close()
    if row and check_password_hash(row[1], password):
        return row[0]
    return None

# --- User Auth Helpers ---
def get_user_id():
    return session.get('user_id')

def register_user(username, password):
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    try:
        pw_hash = generate_password_hash(password)
        c.execute('INSERT INTO users (username, password) VALUES (?, ?)', (username, pw_hash))
        conn.commit()
        user_id = c.lastrowid
    except sqlite3.IntegrityError:
        user_id = None
    conn.close()
    return user_id

def verify_user(username, password):
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('SELECT id, password FROM users WHERE username=?', (username,))
    row = c.fetchone()
    conn.close()
    if row and check_password_hash(row[1], password):
        return row[0]
    return None

@app.route('/login', methods=['GET', 'POST'])
def login():
    form = LoginForm()
    error = None
    if form.validate_on_submit():
        username = form.username.data
        password = form.password.data
        user_id = verify_user(username, password)
        if user_id:
            session['user_id'] = user_id
            return redirect(url_for('index'))
        error = 'Invalid credentials'
    return render_template('login.html', form=form, error=error)

@app.route('/register', methods=['GET', 'POST'])
def register():
    form = RegisterForm()
    error = None
    if form.validate_on_submit():
        username = form.username.data
        password = form.password.data
        user_id = register_user(username, password)
        if user_id:
            session['user_id'] = user_id
            # Create default workout state for new user
            conn = sqlite3.connect(DB_PATH)
            c = conn.cursor()
            c.execute('INSERT INTO workout_state (user_id, week, chest, back, shoulders, arms, legs, core) VALUES (?,1,0,0,0,0,0,0)', (user_id,))
            conn.commit()
            conn.close()
            return redirect(url_for('index'))
        error = 'Username already exists'
    return render_template('register.html', form=form, error=error)

@app.route('/logout')
def logout():
    session.pop('user_id', None)
    return redirect(url_for('login'))

def get_state():
    user_id = session.get('user_id')
    if not user_id:
        return {"error": "Not logged in"}
    try:
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        c.execute('SELECT week, chest, back, shoulders, arms, legs, core FROM workout_state WHERE user_id=?', (user_id,))
        row = c.fetchone()
        if not row:
            c.execute('INSERT INTO workout_state (user_id, week, chest, back, shoulders, arms, legs, core) VALUES (?,1,0,0,0,0,0,0)', (user_id,))
            conn.commit()
            c.execute('SELECT week, chest, back, shoulders, arms, legs, core FROM workout_state WHERE user_id=?', (user_id,))
            row = c.fetchone()
        state = dict(zip(['week','chest','back','shoulders','arms','legs','core'], row))
        c.execute('SELECT muscle, sets, timestamp FROM workout_history WHERE user_id=? ORDER BY id DESC LIMIT 50', (user_id,))
        history = [dict(zip(['muscle','sets','timestamp'], r)) for r in c.fetchall()]
        state['history'] = history[::-1] # oldest first
        conn.close()
        return state
    except Exception as e:
        return {"error": str(e)}

def update_state(muscle, sets):
    user_id = session.get('user_id')
    if not user_id or muscle not in ['chest','back','shoulders','arms','legs','core']:
        return 0
    try:
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        c.execute('SELECT 1 FROM workout_state WHERE user_id=?', (user_id,))
        if not c.fetchone():
            c.execute('INSERT INTO workout_state (user_id, week, chest, back, shoulders, arms, legs, core) VALUES (?,1,0,0,0,0,0,0)', (user_id,))
            conn.commit()
        c.execute(f'SELECT {muscle} FROM workout_state WHERE user_id=?', (user_id,))
        res = c.fetchone()
        current = res[0] if res else 0
        new_val = max(0, current + sets)
        c.execute(f'UPDATE workout_state SET {muscle}=? WHERE user_id=?', (new_val, user_id))
        conn.commit()
        conn.close()
        return new_val
    except Exception:
        return 0

def add_history(muscle, sets):
    user_id = session.get('user_id')
    if not user_id or muscle not in ['chest','back','shoulders','arms','legs','core']:
        return
    try:
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        c.execute('SELECT 1 FROM workout_state WHERE user_id=?', (user_id,))
        if not c.fetchone():
            c.execute('INSERT INTO workout_state (user_id, week, chest, back, shoulders, arms, legs, core) VALUES (?,1,0,0,0,0,0,0)', (user_id,))
            conn.commit()
        c.execute('INSERT INTO workout_history (user_id, muscle, sets, timestamp) VALUES (?, ?, ?, ?)',
                  (user_id, muscle, sets, datetime.now().isoformat()))
        conn.commit()
        conn.close()
    except Exception:
        pass

def reset_all():
    user_id = session.get('user_id')
    if not user_id:
        return
    try:
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        c.execute('UPDATE workout_state SET week=week+1, chest=0, back=0, shoulders=0, arms=0, legs=0, core=0 WHERE user_id=?', (user_id,))
        c.execute('DELETE FROM workout_history WHERE user_id=?', (user_id,))
        conn.commit()
        conn.close()
    except Exception:
        pass

init_db()

@app.route('/')
def index():
    if not session.get('user_id'):
        return redirect(url_for('login'))
    user_id = session['user_id']
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('SELECT username FROM users WHERE id=?', (user_id,))
    row = c.fetchone()
    username = row[0] if row else 'Unknown'
    conn.close()
    return render_template('index.html', username=username)

@app.route('/api/workout', methods=['GET'])
def get_workout():
    if not session.get('user_id'):
        return jsonify({"error": "Not logged in"}), 401
    return jsonify(get_state())

@app.route('/api/add_workout', methods=['POST'])
def add_workout():
    if not session.get('user_id'):
        return jsonify({"error": "Not logged in"}), 401
    data = request.json
    muscle = data.get('muscle')
    sets = data.get('sets', 0)
    if muscle not in ['chest','back','shoulders','arms','legs','core']:
        return jsonify({"error": "Invalid muscle group"}), 400
    try:
        update_state(muscle, sets)
        add_history(muscle, sets)
        return jsonify(get_state())
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/reset_week', methods=['POST'])
def reset_week():
    if not session.get('user_id'):
        return jsonify({"error": "Not logged in"}), 401
    reset_all()
    return jsonify(get_state())

@app.route('/profile')
def profile():
    if 'user_id' not in session:
        return redirect(url_for('login'))
    user_id = session['user_id']
    DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'workout_data.db')
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    # Get username from DB
    c.execute('SELECT username FROM users WHERE id=?', (user_id,))
    row = c.fetchone()
    username = row[0] if row else "User"
    # Get stats
    c.execute('SELECT week, chest, back, shoulders, arms, legs, core FROM workout_state WHERE user_id=?', (user_id,))
    stats = c.fetchone()
    # Get history and group by date and muscle
    c.execute('SELECT muscle, sets, timestamp FROM workout_history WHERE user_id=? ORDER BY timestamp DESC LIMIT 200', (user_id,))
    raw_history = c.fetchall()
    conn.close()

    # Group by date and muscle
    from collections import defaultdict
    import datetime
    grouped = defaultdict(lambda: defaultdict(int))
    for muscle, sets, timestamp in raw_history:
        date = timestamp[:10]  # YYYY-MM-DD
        grouped[date][muscle] += sets

    # Prepare for template: list of (date, [(muscle, total_sets), ...])
    grouped_history = []
    for date in sorted(grouped.keys(), reverse=True):
        muscles = [(muscle, grouped[date][muscle]) for muscle in grouped[date]]
        grouped_history.append((date, muscles))

    stats_dict = None
    if stats:
        stats_dict = {
            'week': stats[0],
            'chest': stats[1],
            'back': stats[2],
            'shoulders': stats[3],
            'arms': stats[4],
            'legs': stats[5],
            'core': stats[6]
        }
    return render_template('profile.html', username=username, stats=stats_dict, grouped_history=grouped_history)

if __name__ == '__main__':
    app.run(debug=True)
