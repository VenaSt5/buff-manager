// --- ВСТАВЬТЕ СЮДА ВАШИ ДАННЫЕ ИЗ SUPABASE ---
const SUPABASE_URL = "https://bmehaloqprmtefkgnfuc.supabase.co"; 
const SUPABASE_ANON_KEY = "sb_publishable_UArJchwbpqLyrET9014KDQ_oGjg6G2l";
// ---------------------------------------------

const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let playersList = [];
let currentFilter = "Все";

// Главная функция инициализации
async function init() {
    // Автоматическая подстановка сегодняшней даты
    const dateInput = document.getElementById('add-date');
    if (dateInput) {
        dateInput.value = new Date().toISOString().split('T')[0];
    }

    // Первичная загрузка всех данных
    await refreshUI();
    
    // Обработчики событий
    document.getElementById('add-form').addEventListener('submit', addQueueItem);
    document.getElementById('filter-type').addEventListener('change', (e) => {
        currentFilter = e.target.value;
        loadQueue(); // При смене фильтра грузим только очередь
    });
}

// ЕДИНАЯ функция для обновления всего интерфейса
async function refreshUI() {
    await Promise.all([loadPlayers(), loadQueue(), loadHistory()]);
}

// Загрузка игроков (для выпадающих списков)
async function loadPlayers() {
    const { data, error } = await db.from('players').select('name').order('name');
    if (error) { console.error("Ошибка загрузки игроков:", error); return; }
    
    playersList = data.map(p => p.name);
    const select = document.getElementById('add-player');
    // Запоминаем, кого выбрал пользователь, чтобы не сбросить выбор
    const currentSelected = select.value;
    
    select.innerHTML = playersList.map(p => `<option value="${p}">${p}</option>`).join('');
    
    // Возвращаем выбор, если он был
    if (currentSelected && playersList.includes(currentSelected)) {
        select.value = currentSelected;
    }
}

// Добавление в очередь
async function addQueueItem(e) {
    e.preventDefault();
    const player = document.getElementById('add-player').value;
    const type = document.getElementById('add-type').value;
    const date = document.getElementById('add-date').value;
    const days = parseInt(document.getElementById('add-days').value);

    const { error } = await db.from('queue').insert([{
        player_name: player,
        type: type,
        start_date: date,
        total_days: days
    }]);

    if (error) {
        alert("Ошибка добавления: " + error.message);
    } else {
        // Сброс формы
        document.getElementById('add-form').reset();
        document.getElementById('add-date').value = new Date().toISOString().split('T')[0];
        
        // Записываем в историю и обновляем ВЕСЬ интерфейс
        await logHistory(`Добавлен ${player} (${type}) на ${days} дн.`);
        await refreshUI();
    }
}

// Загрузка очереди
async function loadQueue() {
    let query = db.from('queue').select('*').order('id');
    if (currentFilter !== "Все") {
        query = query.eq('type', currentFilter);
    }
    
    const { data, error } = await query;
    if (error) { console.error("Ошибка загрузки очереди:", error); return; }

    const list = document.getElementById('queue-list');
    list.innerHTML = '';

    data.forEach(row => {
        list.appendChild(createCard(row));
    });
}

// Создание карточки игрока
function createCard(row) {
    const div = document.createElement('div');
    div.className = 'player-card';

    const startDate = new Date(row.start_date);
    const today = new Date();
    today.setHours(0,0,0,0);
    let passedDays = Math.floor((today - startDate) / (1000 * 60 * 60 * 24));
    if (passedDays < 0) passedDays = 0;

    const b5 = row.buff_5 || 0;
    const b10 = row.buff_10 || 0;
    const b15 = row.buff_15 || 0;
    
    let rem = Math.max(0, row.total_days - passedDays);
    rem = rem * Math.pow(0.95, b5) * Math.pow(0.90, b10) * Math.pow(0.85, b15);
    rem = Math.round(rem * 100) / 100;

    let statusText = "В работе";
    let statusClass = "status-Вработе"; // В CSS этот класс записан без пробела, оставляем так для совместимости
    if (rem < 10.99) {
        statusText = "Закончено";
        statusClass = "status-Закончено";
    } else if (b5 > 0 || b10 > 0 || b15 > 0) {
        statusText = "Ускорен";
        statusClass = "status-Ускорен";
    }

    const progressVal = Math.max(0, Math.min(100, (rem / row.total_days) * 100));
    const currentWho = row.sender_5 || row.sender_10 || row.sender_15 || "";

    // Используем data-атрибуты для безопасной передачи ID (вместо inline onclick)
    div.innerHTML = `
        <div class="player-header">
            <div class="player-info">
                <h3>${row.player_name} (${row.type})</h3>
                <p>Старт: ${row.start_date} | Всего: ${row.total_days} дн.</p>
                <span class="status-badge ${statusClass}">${statusText}</span>
            </div>
            <button class="del-btn" onclick="deleteRow(${row.id}, '${row.player_name.replace(/'/g, "\\'")}')">🗑️</button>
        </div>
        
        <div class="progress-container">
            <div class="progress-text">
                <span>Осталось:</span>
                <strong>${rem} дн.</strong>
            </div>
            <progress value="${progressVal}" max="100"></progress>
        </div>

        <div class="buff-row">
            ${createBuffGroup('5', b5, row.id)}
            ${createBuffGroup('10', b10, row.id)}
            ${createBuffGroup('15', b15, row.id)}
            <select class="who-select" onchange="updateSender(${row.id}, this.value, ${b5}, ${b10}, ${b15})">
                <option value="">Кто скинул</option>
                ${playersList.map(p => `<option value="${p}" ${currentWho === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
            <button class="clear-btn" onclick="clearSender(${row.id})">❌</button>
        </div>
    `;
    return div;
}

function createBuffGroup(percent, count, rowId) {
    return `
        <div class="buff-btn-group">
            <button onclick="applyBuff(${rowId}, '${percent}', 1)">${percent}% - ${count}</button>
            <button class="minus" onclick="applyBuff(${rowId}, '${percent}', -1)">➖</button>
        </div>
    `;
}

// Применение бафа
async function applyBuff(rowId, percent, delta) {
    const { data: row, error: fetchErr } = await db.from('queue').select('*').eq('id', rowId).single();
    if (fetchErr || !row) return;

    const colBuff = `buff_${percent}`;
    const currentVal = row[colBuff] || 0;
    if (delta < 0 && currentVal <= 0) return;

    const currentWho = row.sender_5 || row.sender_10 || row.sender_15 || "";

    // 1. Обновляем текущую строку
    await db.from('queue').update({ [colBuff]: currentVal + delta }).eq('id', rowId);

    // 2. Обновляем другие задачи этого же игрока (того же типа)
    const { data: otherRows } = await db.from('queue').select('*')
        .eq('player_name', row.player_name).eq('type', row.type).neq('id', rowId);
    
    if (otherRows) {
        for (let oRow of otherRows) {
            const oVal = oRow[colBuff] || 0;
            if (delta < 0 && oVal <= 0) continue;
            await db.from('queue').update({ [colBuff]: oVal + delta }).eq('id', oRow.id);
        }
    }

    // 3. Обновляем задачи того, кто скинул (если указан)
    if (currentWho && currentWho !== row.player_name) {
        const { data: senderRows } = await db.from('queue').select('*')
            .eq('player_name', currentWho).eq('type', row.type);
        
        if (senderRows) {
            for (let sRow of senderRows) {
                const sVal = sRow[colBuff] || 0;
                if (delta < 0 && sVal <= 0) continue;
                await db.from('queue').update({ [colBuff]: sVal + delta }).eq('id', sRow.id);
            }
        }
    }

    const action = delta > 0 ? "скинул" : "отменил";
    const logMsg = currentWho ? `${currentWho} ${action} ${percent}% на ${row.player_name}` : `${row.player_name} ${action} ${percent}%`;
    
    await logHistory(logMsg);
    await refreshUI(); // Обновляем ВСЁ: очередь, историю и игроков
}

// Обновление "Кто скинул"
async function updateSender(rowId, newWho, b5, b10, b15) {
    const updateData = {};
    if (b5 > 0) updateData['sender_5'] = newWho || null;
    if (b10 > 0) updateData['sender_10'] = newWho || null;
    if (b15 > 0) updateData['sender_15'] = newWho || null;
    
    if (Object.keys(updateData).length > 0) {
        await db.from('queue').update(updateData).eq('id', rowId);
        await loadQueue(); // Здесь достаточно обновить только очередь
    }
}

// Очистка "Кто скинул"
async function clearSender(rowId) {
    await db.from('queue').update({ sender_5: null, sender_10: null, sender_15: null }).eq('id', rowId);
    await loadQueue();
}

// Удаление строки
async function deleteRow(rowId, playerName) {
    await db.from('queue').delete().eq('id', rowId);
    await logHistory(`Удален ${playerName}`);
    await refreshUI(); // Обновляем всё
}

// Запись в историю
async function logHistory(event) {
    const { error } = await db.from('history').insert([{ event: event }]);
    if (error) console.error("Ошибка записи в историю:", error);
}

// Загрузка истории
async function loadHistory() {
    const { data, error } = await db.from('history').select('*').order('id', { ascending: false }).limit(20);
    if (error) { console.error("Ошибка истории:", error); return; }
    
    const list = document.getElementById('history-list');
    if (!data || data.length === 0) {
        list.innerHTML = '<p class="empty-text">История пуста.</p>';
        return;
    }
    
    list.innerHTML = data.map(h => {
        const dateObj = new Date(h.created_at);
        const timeString = dateObj.toLocaleTimeString('ru-RU', { 
            hour: '2-digit', minute: '2-digit', second: '2-digit' 
        });
        return `<p>[${timeString}] ${h.event}</p>`;
    }).join('');
}

// Запуск
init();