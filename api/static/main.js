// Show error to user
function showError(msg) {
    alert(msg);
}

function safeQuerySelectorAll(sel) {
    try { return document.querySelectorAll(sel); } catch { return []; }
}
function safeGetElementById(id) {
    try { return document.getElementById(id); } catch { return null; }
}

// Update workout history log
function updateWorkoutHistory() {
    const historyDiv = safeGetElementById('workout-history');
    if (!historyDiv) return;
    const history = window.workoutData && window.workoutData.history ? window.workoutData.history : [];
    if (!history.length) {
        historyDiv.textContent = 'No workouts logged yet. Add your first workout to see history.';
        historyDiv.classList.add('italic', 'text-gray-500');
        return;
    }
    historyDiv.classList.remove('italic', 'text-gray-500');
    historyDiv.innerHTML = `<ul class="space-y-2">${history.slice().reverse().map(entry =>
        `<li class="border-b pb-2"><span class="font-semibold capitalize">${entry.muscle}</span>: <span class="text-indigo-600 font-bold">${entry.sets > 0 ? '+' : ''}${entry.sets}</span> sets <span class="text-gray-400 text-xs">(${new Date(entry.timestamp).toLocaleString()})</span></li>`
    ).join('')}</ul>`;
}
// --- Exercise Guide Modal Logic ---
function createExerciseGuideModal() {
    if (document.getElementById('exercise-guide-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'exercise-guide-modal';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100vw';
    modal.style.height = '100vh';
    modal.style.background = 'rgba(0,0,0,0.4)';
    modal.style.display = 'none';
    modal.style.justifyContent = 'center';
    modal.style.alignItems = 'center';
    modal.style.zIndex = '9999';
    modal.innerHTML = `
        <div id="exercise-guide-content" style="background:#fff;padding:2rem 2.5rem;border-radius:12px;max-width:90vw;max-height:80vh;box-shadow:0 4px 32px rgba(0,0,0,0.2);position:relative;">
            <button id="close-exercise-guide" style="position:absolute;top:0.5rem;right:0.5rem;font-size:1.5rem;background:none;border:none;cursor:pointer;">&times;</button>
            <h2 id="exercise-guide-title" style="margin-top:0"></h2>
            <p id="exercise-guide-text"></p>
        </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('close-exercise-guide').onclick = () => {
        modal.style.display = 'none';
    };
    modal.onclick = (e) => {
        if (e.target === modal) modal.style.display = 'none';
    };
}

function showExerciseGuide(exercise) {
    createExerciseGuideModal();
    const modal = document.getElementById('exercise-guide-modal');
    document.getElementById('exercise-guide-title').textContent = exercise;
    document.getElementById('exercise-guide-text').textContent = exerciseGuides[exercise] || 'No guide available for this exercise.';
    modal.style.display = 'flex';
}

document.addEventListener('DOMContentLoaded', async () => {
    createExerciseGuideModal();
    const data = await fetchWorkoutData();
    updateUI(data);
});

function attachDropdownGuideListener() {
    const dropdown = document.getElementById('recommended-dropdown');
    if (dropdown && !dropdown._guideListenerAttached) {
        dropdown.addEventListener('change', function() {
            const ex = this.value;
            if (ex) showExerciseGuide(ex);
        });
        dropdown._guideListenerAttached = true;
    }
}
feather.replace();
AOS.init();

const targets = {
    chest: { min: 12, max: 12 },
    back: { min: 12, max: 12 },
    shoulders: { min: 9, max: 9 },
    arms: { min: 10, max: 10 },
    legs: { min: 12, max: 12 },
    core: { min: 6, max: 6 }
};

const recommendedExercises = {
    chest: ['Bench Press', 'Incline Dumbbell Press', 'Chest Fly'],
    back: ['Pull-Ups', 'Barbell Row', 'Lat Pulldown'],
    shoulders: ['Overhead Press', 'Lateral Raise', 'Front Raise'],
    arms: ['Bicep Curl', 'Tricep Pushdown', 'Hammer Curl'],
    legs: ['Squats', 'Leg Press', 'Lunges'],
    core: ['Plank', 'Russian Twist', 'Leg Raises']
};

const exerciseGuides = {
    'Bench Press': 'Lie on a bench and press the barbell upwards.',
    'Pull-Ups': 'Grip the bar and pull yourself up until your chin passes the bar.',
    'Squats': 'Keep your back straight, bend your knees, and lower your hips.',
    'Overhead Press': 'Lift dumbbells or barbell overhead from shoulder height.',
    'Plank': 'Keep your body straight and hold the position for time.',
    'Bicep Curl': 'Curl the dumbbell towards your shoulder while keeping elbows close.'
};

async function fetchWorkoutData() {
    try {
        const res = await fetch('/api/workout');
        const data = await res.json();
        if (data && data.error) throw new Error(data.error);
        return data;
    } catch (e) {
        showError('Failed to load workout data: ' + e.message);
        return {week: 1, chest: 0, back: 0, shoulders: 0, arms: 0, legs: 0, core: 0, history: []};
    }
}

async function saveWorkout(muscle, sets) {
    try {
        const res = await fetch('/api/add_workout', {
            method:'POST',
            headers:{'Content-Type':'application/json'},
            body: JSON.stringify({ muscle, sets })
        });
        const data = await res.json();
        if (data && data.error) throw new Error(data.error);
        updateUI(data);
    } catch (e) {
        showError('Failed to save workout: ' + e.message);
    }
}

async function resetWeek() {
    try {
        const res = await fetch('/api/reset_week', { method:'POST' });
        const data = await res.json();
        if (data && data.error) throw new Error(data.error);
        updateUI(data);
    } catch (e) {
        showError('Failed to reset week: ' + e.message);
    }
}

async function updateUI(data) {
    window.workoutData = data;
    ['chest','back','shoulders','arms','legs','core'].forEach(m=>{
        const setsEl = safeGetElementById(`${m}-sets`);
        if (setsEl) setsEl.textContent = data[m];
        updateProgressBar(m,data[m]);
        updateWeeklyProgress(m,data[m]);
    });
    updateRecommendations();
    attachDropdownGuideListener();
    updateWorkoutHistory();
    const weekEl = safeGetElementById('currentWeek');
    if (weekEl) weekEl.textContent = `Week ${data.week}`;
}

function updateProgressBar(muscle, sets) {
    const pct = Math.min((sets/targets[muscle].max)*100, 100);
    const bar = safeGetElementById(`${muscle}-progress`);
    if (bar) bar.style.width = `${pct}%`;
}

function updateWeeklyProgress(muscle, sets) {
    const pct = Math.min(Math.round((sets/targets[muscle].max)*100), 100);
    const perc = safeGetElementById(`${muscle}-percentage`);
    const bar = safeGetElementById(`${muscle}-week-progress`);
    if (perc) perc.textContent = `${pct}%`;
    if (bar) bar.style.width = `${pct}%`;
}

safeQuerySelectorAll('.add-set').forEach(btn=>{
    btn.addEventListener('click', ()=>{
        const m = btn.closest('.muscle-group')?.dataset.muscle;
        if (m) saveWorkout(m,1);
    });
});
safeQuerySelectorAll('.remove-set').forEach(btn=>{
    btn.addEventListener('click', ()=>{
        const m = btn.closest('.muscle-group')?.dataset.muscle;
        if(m && window.workoutData && window.workoutData[m]>0) saveWorkout(m,-1);
    });
});

const quickAddBtn = safeGetElementById('quick-add');
if (quickAddBtn) quickAddBtn.addEventListener('click', ()=>{
    const m = safeGetElementById('quick-muscle')?.value;
    const sets = parseInt(safeGetElementById('quick-sets')?.value);
    if(m && sets>0) saveWorkout(m, sets);
    if (safeGetElementById('quick-sets')) safeGetElementById('quick-sets').value=3;
});

const resetBtn = safeGetElementById('resetWeek');
if (resetBtn) resetBtn.addEventListener('click', ()=>{
    if(confirm('Are you sure you want to reset all progress for this week?')) resetWeek();
});

// Recommendations dropdown and exercise guide popup
function updateRecommendations() {
    const data = window.workoutData || {};
    let priorityMuscle = null;
    let maxDeficit = 0;
    for (const m in targets) {
        const deficit = (targets[m].min - (data[m]||0));
        if (deficit > maxDeficit && deficit > 0) {
            maxDeficit = deficit;
            priorityMuscle = m;
        }
    }
    const recDiv = safeGetElementById('priority-recommendation');
    if (recDiv) {
        recDiv.innerHTML = priorityMuscle
            ? `<div class="flex items-center"><i data-feather="alert-circle" class="text-indigo-500 mr-2"></i><span class="font-medium">Priority: Work on ${priorityMuscle.toUpperCase()}</span></div>`
            : 'All muscles are on target!';
    }
    feather.replace();

    const dropdown = safeGetElementById('recommended-dropdown');
    if (!dropdown) return;
    dropdown.innerHTML = '<option value="">Select an exercise...</option>';
    let found = false;
    for (const m in targets) {
        if ((data[m]||0) < targets[m].min) {
            recommendedExercises[m].forEach(ex => {
                const opt = document.createElement('option');
                opt.value = ex;
                opt.textContent = ex;
                dropdown.appendChild(opt);
                found = true;
            });
        }
    }
    // If no muscle is below min, show all exercises as fallback
    if (!found) {
        for (const m in recommendedExercises) {
            recommendedExercises[m].forEach(ex => {
                const opt = document.createElement('option');
                opt.value = ex;
                opt.textContent = ex + ' (' + m + ')';
                dropdown.appendChild(opt);
            });
        }
    }
}

// Create modal for exercise guide
function createExerciseGuideModal() {
    if (document.getElementById('exercise-guide-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'exercise-guide-modal';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100vw';
    modal.style.height = '100vh';
    modal.style.background = 'rgba(0,0,0,0.4)';
    modal.style.display = 'none';
    modal.style.justifyContent = 'center';
    modal.style.alignItems = 'center';
    modal.style.zIndex = '9999';
    modal.innerHTML = `
        <div id="exercise-guide-content" style="background:#fff;padding:2rem 2.5rem;border-radius:12px;max-width:90vw;max-height:80vh;box-shadow:0 4px 32px rgba(0,0,0,0.2);position:relative;">
            <button id="close-exercise-guide" style="position:absolute;top:0.5rem;right:0.5rem;font-size:1.5rem;background:none;border:none;cursor:pointer;">&times;</button>
            <h2 id="exercise-guide-title" style="margin-top:0"></h2>
            <p id="exercise-guide-text"></p>
        </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('close-exercise-guide').onclick = () => {
        modal.style.display = 'none';
    };
    modal.onclick = (e) => {
        if (e.target === modal) modal.style.display = 'none';
    };
}

// Show the modal with the guide
function showExerciseGuide(exercise) {
    createExerciseGuideModal();
    const modal = document.getElementById('exercise-guide-modal');
    document.getElementById('exercise-guide-title').textContent = exercise;
    document.getElementById('exercise-guide-text').textContent = exerciseGuides[exercise] || 'No guide available for this exercise.';
    modal.style.display = 'flex';
}

// Add event listener to dropdown for showing guide
document.addEventListener('DOMContentLoaded', () => {
    createExerciseGuideModal();
    const dropdown = safeGetElementById('recommended-dropdown');
    if (dropdown) {
        dropdown.addEventListener('change', function() {
            const ex = this.value;
            if (ex) showExerciseGuide(ex);
        });
    }
});


// Create modal for exercise guide
function createExerciseGuideModal() {
    if (document.getElementById('exercise-guide-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'exercise-guide-modal';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100vw';
    modal.style.height = '100vh';
    modal.style.background = 'rgba(0,0,0,0.4)';
    modal.style.display = 'none';
    modal.style.justifyContent = 'center';
    modal.style.alignItems = 'center';
    modal.style.zIndex = '9999';
    modal.innerHTML = `
        <div id="exercise-guide-content" style="background:#fff;padding:2rem 2.5rem;border-radius:12px;max-width:90vw;max-height:80vh;box-shadow:0 4px 32px rgba(0,0,0,0.2);position:relative;">
            <button id="close-exercise-guide" style="position:absolute;top:0.5rem;right:0.5rem;font-size:1.5rem;background:none;border:none;cursor:pointer;">&times;</button>
            <h2 id="exercise-guide-title" style="margin-top:0"></h2>
            <p id="exercise-guide-text"></p>
        </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('close-exercise-guide').onclick = () => {
        modal.style.display = 'none';
    };
    modal.onclick = (e) => {
        if (e.target === modal) modal.style.display = 'none';
    };
}

// Show the modal with the guide
function showExerciseGuide(exercise) {
    createExerciseGuideModal();
    const modal = document.getElementById('exercise-guide-modal');
    document.getElementById('exercise-guide-title').textContent = exercise;
    document.getElementById('exercise-guide-text').textContent = exerciseGuides[exercise] || 'No guide available for this exercise.';
    modal.style.display = 'flex';
}

// Add event listener to dropdown for showing guide
document.addEventListener('DOMContentLoaded', () => {
    createExerciseGuideModal();
    const dropdown = document.getElementById('recommended-dropdown');
    if (dropdown) {
        dropdown.addEventListener('change', function() {
            const ex = this.value;
            if (ex) showExerciseGuide(ex);
        });
    }
});

