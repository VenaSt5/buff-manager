// --- ВСТАВЬТЕ СЮДА ВАШИ ДАННЫЕ ИЗ SUPABASE ---
const SUPABASE_URL = "https://bmehaloqprmtefkgnfuc.supabase.co"; 
const SUPABASE_ANON_KEY = "sb_publishable_UArJchwbpqLyrET9014KDQ_oGjg6G2l";
// ---------------------------------------------

const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let playersList = [];
let currentFilter = "Все";
let editingRowId = null;

async function init() {
    const dateInput = document.getElementById('add-date');
    if (dateInput) {
        dateInput.value = new Date().toISOString().split('T')[0];
    }

    await refreshUI();
    
    // Обработка формы
    document.getElementById('add-form').addEventListener('submit', addQueueItem);
    
    // Поиск по игрокам (автодополнение)
    const searchInput = document.getElementById('player-search');
    const dropdown = document.getElementById('player-dropdown');
    const hiddenInput = document.getElementById('selected-player-value');
    
    // При клике на поле показываем весь список
    searchInput.addEventListener('focus', () => {
        renderDropdown(playersList);
    });

    // При вводе текста фильтруем
    searchInput.addEventListener('input', (e) => {
        const val = e.target.value.toLowerCase();
        hiddenInput.value = ""; // Сбрасываем скрытое значение при редактировании
        
        const filtered = playersList.filter(p => p.toLowerCase().includes(val));
        renderDropdown(filtered);
    });
    
    function renderDropdown(list) {
        if (list.length === 0) {
            dropdown.innerHTML = '<div class="dropdown-item" style="color:#999; cursor:default;">Ничего не найдено</div>';
        } else {
            dropdown.innerHTML = list.map(p => `<div class="dropdown-item" onclick="selectPlayer('${p.replace(/'/g, "\\'")}')">${p}</div>`).join('');
        }
        dropdown.classList.add('active');
    }
    
    // Скрываем список при клике вне его
    document.addEventListener('click', (e) => {
        // Закрываем, только если кликнули НЕ по полю ввода и НЕ по выпадающему списку
        if (e.target !== searchInput && !dropdown.contains(e.target)) {
            dropdown.classList.remove('active');
        }
    });

    // Фильтр
    document.querySelectorAll('input[name="filter-type"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
            currentFilter = e.target.value;
            loadQueue();
        });
    });
}

// Глобальная функция выбора игрока
window.selectPlayer = function(name) {
    document.getElementById('player-search').value = name;
    document.getElementById('selected-player-value').value = name;
    document.getElementById('player-dropdown').classList.remove('active');
};

async function refreshUI() {
    await Promise.all([loadPlayers(), loadQueue(), loadHistory()]);
}

async function loadPlayers() {
    const { data, error } = await db.from('players').select('name').order('name');
    if (error) { console.error("Ошибка загрузки игроков:", error); return; }
    playersList = data.map(p => p.name);
}

async function addQueueItem(e) {
    e.preventDefault();
    const type = document.querySelector('input[name="add-type"]:checked').value;
    const date = document.getElementById('add-date').value;
    const days = parseInt(document.getElementById('add-days').value);
    
    // Берем ник из скрытого поля, которое заполняется при выборе
    const playerName = document.getElementById('selected-player-value').value;

    if (!playerName) {
        alert("Пожалуйста, выберите игрока из выпадающего списка!");
        return;
    }

    const { error } = await db.from('queue').insert([{
        player_name: playerName,
        type: type,
        start_date: date,
        total_days: days
    }]);

    if (error) {
        alert("Ошибка добавления: " + error.message);
    } else {
        document.getElementById('add-form').reset();
        document.getElementById('add-date').value = new Date().toISOString().split('T')[0];
        document.getElementById('player-search').value = "";
        document.getElementById('selected-player-value').value = "";
        
        await logHistory(`Добавлен ${playerName} (${type}) на ${days} дн.`);
        await refreshUI();
    }
}

async function loadQueue() {
    let query = db.from('queue').select('*').order('id');
    const { data, error } = await query;
    if (error) { console.error("Ошибка загрузки очереди:", error); return; }

    const sectionStroyka = document.getElementById('queue-stroyka');
    const sectionIssledovanie = document.getElementById('queue-issledovanie');
    
    // Логика скрытия/показа колонок
    if (currentFilter === "Стройка") {
        sectionStroyka.style.display = 'block';
        sectionIssledovanie.style.display = 'none';
    } else if (currentFilter === "Исследование") {
        sectionStroyka.style.display = 'none';
        sectionIssledovanie.style.display = 'block';
    } else {
        // "Все" — показываем обе колонки
        sectionStroyka.style.display = 'block';
        sectionIssledovanie.style.display = 'block';
    }

    const listStroyka = sectionStroyka.querySelector('.queue-list');
    const listIssledovanie = sectionIssledovanie.querySelector('.queue-list');
    
    listStroyka.innerHTML = '';
    listIssledovanie.innerHTML = '';

    let hasStroyka = false;
    let hasIssledovanie = false;

    data.forEach(row => {
        const card = createCard(row);
        if (row.type === "Стройка") {
            listStroyka.appendChild(card);
            hasStroyka = true;
        } else if (row.type === "Исследование") {
            listIssledovanie.appendChild(card);
            hasIssledovanie = true;
        }
    });

    if (!hasStroyka) listStroyka.innerHTML = '<p class="empty-text">Нет активных строек.</p>';
    if (!hasIssledovanie) listIssledovanie.innerHTML = '<p class="empty-text">Нет активных исследований.</p>';
}

function createCard(row) {
    const div = document.createElement('div');
    div.className = 'player-card';

    // Если карточка в режиме редактирования, рисуем другую верстку
    if (editingRowId === row.id) {
        div.innerHTML = `
            <div class="edit-row">
                <input type="text" id="edit-name-${row.id}" class="edit-input" value="${row.player_name}" placeholder="Ник">
            </div>
            <div class="edit-row">
                <input type="date" id="edit-date-${row.id}" class="edit-input" value="${row.start_date}">
                <input type="number" id="edit-days-${row.id}" class="edit-input" value="${row.total_days}" min="1">
            </div>
            <div class="edit-row" style="justify-content: flex-end; margin-top: 6px;">
                <button class="btn-cancel" onclick="cancelEdit()">Отмена</button>
                <button class="btn-save" onclick="saveEdit(${row.id})">Сохранить</button>
            </div>
        `;
        return div;
    }

    // Обычный режим отображения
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
    let statusClass = "status-Вработе";
    if (rem < 10.99) {
        statusText = "Закончено";
        statusClass = "status-Закончено";
    } else if (b5 > 0 || b10 > 0 || b15 > 0) {
        statusText = "Ускорен";
        statusClass = "status-Ускорен";
    }

    const progressVal = Math.max(0, Math.min(100, (rem / row.total_days) * 100));
    const currentWho = row.sender_5 || row.sender_10 || row.sender_15 || "";

    div.innerHTML = `
        <div class="player-header">
            <div class="player-info-group">
                <h3>${row.player_name}</h3>
                <p>${row.start_date} | ${row.total_days} дн.</p>
                <span class="status-badge ${statusClass}">${statusText}</span>
            </div>
            <div>
                <button class="action-btn" onclick="startEdit(${row.id})" title="Редактировать">✏️</button>
                <button class="action-btn" onclick="deleteRow(${row.id}, '${row.player_name.replace(/'/g, "\\'")}')" title="Удалить">🗑️</button>
            </div>
        </div>
        
        <div class="progress-container">
            <span class="progress-text">${rem} дн.</span>
            <progress value="${progressVal}" max="100"></progress>
        </div>

        <div class="buff-row">
            ${createBuffGroup('5', b5, row.id)}
            ${createBuffGroup('10', b10, row.id)}
            ${createBuffGroup('15', b15, row.id)}
            
            <div class="sender-group">
                <select class="who-select" onchange="updateSender(${row.id}, this.value, ${b5}, ${b10}, ${b15})">
                    <option value="">Кто скинул</option>
                    ${playersList.map(p => `<option value="${p}" ${currentWho === p ? 'selected' : ''}>${p}</option>`).join('')}
                </select>
                <button class="clear-btn" onclick="clearSender(${row.id})">X</button>
            </div>
        </div>
    `;
    return div;
}

function createBuffGroup(percent, count, rowId) {
    return `
        <div class="buff-btn-group">
            <button onclick="applyBuff(${rowId}, '${percent}', 1)">${percent}% - ${count}</button>
            <button class="minus" onclick="applyBuff(${rowId}, '${percent}', -1)">-</button>
        </div>
    `;
}

async function applyBuff(rowId, percent, delta) {
    const { data: row, error: fetchErr } = await db.from('queue').select('*').eq('id', rowId).single();
    if (fetchErr || !row) return;

    const colBuff = `buff_${percent}`;
    const currentVal = row[colBuff] || 0;
    if (delta < 0 && currentVal <= 0) return;

    const currentWho = row.sender_5 || row.sender_10 || row.sender_15 || "";

    await db.from('queue').update({ [colBuff]: currentVal + delta }).eq('id', rowId);

    const { data: otherRows } = await db.from('queue').select('*')
        .eq('player_name', row.player_name).eq('type', row.type).neq('id', rowId);
    
    if (otherRows) {
        for (let oRow of otherRows) {
            const oVal = oRow[colBuff] || 0;
            if (delta < 0 && oVal <= 0) continue;
            await db.from('queue').update({ [colBuff]: oVal + delta }).eq('id', oRow.id);
        }
    }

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
    await refreshUI();
}

async function updateSender(rowId, newWho, b5, b10, b15) {
    const updateData = {};
    if (b5 > 0) updateData['sender_5'] = newWho || null;
    if (b10 > 0) updateData['sender_10'] = newWho || null;
    if (b15 > 0) updateData['sender_15'] = newWho || null;
    
    if (Object.keys(updateData).length > 0) {
        await db.from('queue').update(updateData).eq('id', rowId);
        await loadQueue();
    }
}

async function clearSender(rowId) {
    await db.from('queue').update({ sender_5: null, sender_10: null, sender_15: null }).eq('id', rowId);
    await loadQueue();
}

// Включение режима редактирования
window.startEdit = function(rowId) {
    editingRowId = rowId;
    loadQueue(); // Перерисовываем очередь, чтобы карточка сменила вид
};

// Отмена редактирования
window.cancelEdit = function() {
    editingRowId = null;
    loadQueue();
};

// Сохранение изменений
window.saveEdit = async function(rowId) {
    const newName = document.getElementById(`edit-name-${rowId}`).value.trim();
    const newDate = document.getElementById(`edit-date-${rowId}`).value;
    const newDays = parseInt(document.getElementById(`edit-days-${rowId}`).value);

    if (!newName || !newDate || !newDays) {
        alert("Заполните все поля!");
        return;
    }

    // Получаем старую информацию, чтобы записать в историю
    const { data: oldRow } = await db.from('queue').select('player_name').eq('id', rowId).single();
    const oldName = oldRow ? oldRow.player_name : "Неизвестно";

    const { error } = await db.from('queue').update({
        player_name: newName,
        start_date: newDate,
        total_days: newDays
    }).eq('id', rowId);

    if (error) {
        alert("Ошибка при сохранении: " + error.message);
    } else {
        editingRowId = null; // Выключаем режим редактирования
        
        // Логируем изменение
        let logMsg = `Изменен ${oldName}`;
        if (oldName !== newName) logMsg += ` -> ${newName}`;
        await logHistory(logMsg);
        
        await refreshUI();
    }
};

// Функция копирования списка в буфер обмена
window.copyQueue = async function(type) {
    // Берем данные прямо из базы, чтобы список был максимально актуальным
    let query = db.from('queue').select('*').eq('type', type).order('id');
    const { data, error } = await query;
    
    if (error) {
        alert("Ошибка при получении списка: " + error.message);
        return;
    }

    if (data.length === 0) {
        alert(`Список "${type}" пуст!`);
        return;
    }

    let text = `📌 Очередь: ${type === 'Стройка' ? 'Стройка' : 'Исследования'}\n\n`;
    
    data.forEach((row, index) => {
        // Используем ту же логику расчета, что и в карточке, но с точностью до часов
        const startDate = new Date(row.start_date); // Дата старта (00:00)
        const today = new Date(); // Текущее время со всеми часами
        
        // Считаем разницу в миллисекундах
        let diffMs = today - startDate;
        if (diffMs < 0) diffMs = 0;
        
        // Переводим в дни и часы (1 день = 24 часа)
        let passedDays = diffMs / (1000 * 60 * 60 * 24);
        
        const b5 = row.buff_5 || 0;
        const b10 = row.buff_10 || 0;
        const b15 = row.buff_15 || 0;
        
        // Применяем бафы к оставшемуся времени
        let remDays = Math.max(0, row.total_days - passedDays);
        remDays = remDays * Math.pow(0.95, b5) * Math.pow(0.90, b10) * Math.pow(0.85, b15);
        
        // Переводим в целые дни и часы
        const fullDays = Math.floor(remDays);
        const fullHours = Math.round((remDays - fullDays) * 24);
        
        // Форматируем строку
        let timeStr = "";
        if (fullDays > 0) timeStr += `${fullDays}дн. `;
        if (fullHours > 0 || fullDays === 0) timeStr += `${fullHours}ч.`;
        
        // Добавляем статус, если он важен
        let statusEmoji = "";
        if (remDays < 10.99) statusEmoji = "🟢 "; // Готово
        else if (b5 > 0 || b10 > 0 || b15 > 0) statusEmoji = "⚡ "; // Ускорен
        
        text += `${index + 1}. ${statusEmoji}${row.player_name} — ${timeStr.trim()}\n`;
    });

    // Копируем в буфер
    try {
        await navigator.clipboard.writeText(text);
        // Показываем красивое уведомление
        showToast("Текст скопирован! Можно вставлять в чат.");
    } catch (err) {
        // Если браузер не поддерживает API буфера обмена (например, старый)
        prompt("Браузер не смог скопировать автоматически. Скопируйте вручную:", text);
    }
};

// Простое всплывающее уведомление (вместо alert)
function showToast(message) {
    const toast = document.createElement('div');
    toast.textContent = message;
    toast.style.position = 'fixed';
    toast.style.bottom = '20px';
    toast.style.left = '50%';
    toast.style.transform = 'translateX(-50%)';
    toast.style.background = '#333';
    toast.style.color = '#fff';
    toast.style.padding = '10px 20px';
    toast.style.borderRadius = '8px';
    toast.style.zIndex = '1000';
    toast.style.fontSize = '0.9rem';
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s';
    document.body.appendChild(toast);
    
    setTimeout(() => toast.style.opacity = '1', 10);
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => document.body.removeChild(toast), 300);
    }, 2500);
}

async function deleteRow(rowId, playerName) {
    await db.from('queue').delete().eq('id', rowId);
    await logHistory(`Удален ${playerName}`);
    await refreshUI();
}

async function logHistory(event) {
    const { error } = await db.from('history').insert([{ event: event }]);
    if (error) console.error("Ошибка записи в историю:", error);
}

async function loadHistory() {
    const { data, error } = await db.from('history').select('*').order('id', { ascending: false }).limit(100);
    if (error) { console.error("Ошибка истории:", error); return; }
    
    const list = document.getElementById('history-list');
    if (!data || data.length === 0) {
        list.innerHTML = '<p class="empty-text">История пуста.</p>';
        return;
    }
    
    list.innerHTML = data.map(h => {
        // 1. Парсим дату из базы. 
        // ВАЖНО: Если Supabase отдает время без "Z" в конце, добавляем ее, чтобы JS понял, что это UTC.
        let rawDate = h.created_at;
        if (rawDate && !rawDate.endsWith('Z') && !rawDate.includes('+')) {
            rawDate += 'Z';
        }
        const dateObj = new Date(rawDate);
        
        // 2. Форматируем под московское время (Europe/Moscow)
        const optionsDate = { timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', year: 'numeric' };
        const optionsTime = { timeZone: 'Europe/Moscow', hour: '2-digit', minute: '2-digit', second: '2-digit' };
        
        // Если браузер вдруг не поддерживает Europe/Moscow, сделаем ручной сдвиг на +3 часа
        let dateString, timeString;
        try {
            dateString = dateObj.toLocaleDateString('ru-RU', optionsDate);
            timeString = dateObj.toLocaleTimeString('ru-RU', optionsTime);
        } catch (e) {
            // Ручной сдвиг для Москвы (UTC+3)
            const mskDate = new Date(dateObj.getTime() + (3 * 60 * 60 * 1000));
            dateString = mskDate.toLocaleDateString('ru-RU');
            timeString = mskDate.toLocaleTimeString('ru-RU', { hour12: false });
        }
        
        return `<p><span style="color:#9ca3af; font-size:0.75rem;">[${dateString} ${timeString}]</span> ${h.event}</p>`;
    }).join('');
}

init();