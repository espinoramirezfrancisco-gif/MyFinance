
/* =====================================
   MYFINANCE - MOTOR DEL DASHBOARD
===================================== */

// CONFIGURACIÓN GENERAL
let financialData = {
    budgets: [],
    movements: [],
    provisions: [],
    netWorth: []
};

let netWorthChart = null;
let savingsRateChart = null;

let selectedProvisionName = null;
let selectedCategoryName = null;

// REFERENCIAS A LOS DETALLES
let categoryDetailElement = document.getElementById("category-detail");
let provisionDetailElement = document.getElementById("provision-detail");

// =====================================
// UTILIDADES
// =====================================

function formatMoney(value) {
    return new Intl.NumberFormat("es-MX", {
        style: "currency",
        currency: "MXN",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(Number(value) || 0);
}

function formatPercentage(value) {
    if (value === null || value === undefined || !Number.isFinite(value)) {
        return "No disponible";
    }

    return `${value.toFixed(1)}%`;
}

function parseNumber(value) {
    if (typeof value === "number") return value;

    if (value === null || value === undefined || value === "") {
        return 0;
    }

    const number = Number(
        String(value).replace(/[$,\s]/g, "")
    );

    return Number.isFinite(number) ? number : 0;
}

// =====================================
// FECHAS
// =====================================

function parseDate(value) {
    if (value instanceof Date && !isNaN(value)) {
        return new Date(
            value.getFullYear(),
            value.getMonth(),
            value.getDate()
        );
    }

    if (typeof value === "number") {
        const parsed = XLSX.SSF.parse_date_code(value);

        if (parsed) {
            return new Date(parsed.y, parsed.m - 1, parsed.d);
        }
    }

    if (typeof value === "string") {
        const text = value.trim();

        let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);

        if (match) {
            return new Date(
                Number(match[1]),
                Number(match[2]) - 1,
                Number(match[3])
            );
        }

        match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);

        if (match) {
            return new Date(
                Number(match[3]),
                Number(match[2]) - 1,
                Number(match[1])
            );
        }

        const fallback = new Date(text);

        if (!isNaN(fallback)) {
            return new Date(
                fallback.getFullYear(),
                fallback.getMonth(),
                fallback.getDate()
            );
        }
    }

    return null;
}

function formatDate(date) {
    if (!date || isNaN(date)) return "Sin fecha";

    return date.toLocaleDateString("es-MX", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function getMonthKey(date) {
    if (!date) return "";

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");

    return `${year}-${month}`;
}

function getSelectedMonth() {
    const element = document.getElementById("selected-month");
    return element ? element.value : "";
}

function getMonthStart(month) {
    const [year, monthNumber] = month.split("-").map(Number);
    return new Date(year, monthNumber - 1, 1);
}

function getMonthEnd(month) {
    const [year, monthNumber] = month.split("-").map(Number);

    return new Date(
        year,
        monthNumber,
        0,
        23,
        59,
        59,
        999
    );
}

function updateLastUpdateDate() {
    const element = document.getElementById("last-update-date");

    if (!element) return;

    if (!financialData.netWorth.length) {
        element.textContent = "Sin registros";
        return;
    }

    const latestDate = financialData.netWorth.reduce(
        (latest, item) => item.date > latest ? item.date : latest,
        financialData.netWorth[0].date
    );

    element.textContent = formatDate(latestDate);
}

// =====================================
// NORMALIZAR CATEGORÍAS Y TIPOS
// =====================================

function normalizeCategory(value) {
    return String(value || "")
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function isLoanCategory(category) {
    return normalizeCategory(category) === "prestamos";
}

function normalizeProvisionType(value) {
    return String(value || "")
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

// Para datos antiguos sin Tipo, se conserva la clasificación como Gasto.
function normalizeMovementType(value) {
    const normalized = String(value || "")
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

    if (normalized === "ingreso") return "Ingreso";

    return "Gasto";
}

// =====================================
// NAVEGACIÓN ENTRE PÁGINAS
// =====================================

function showPage(pageId) {
    const pages = document.querySelectorAll(".dashboard-page");
    const navButtons = document.querySelectorAll(".nav-link");

    const targetPage = document.getElementById(pageId);

    if (!targetPage || !targetPage.classList.contains("dashboard-page")) {
        console.warn("No se encontró la página:", pageId);
        return;
    }

    pages.forEach(page => {
        page.hidden = page.id !== pageId;
    });

    navButtons.forEach(button => {
        const isActive = button.dataset.page === pageId;

        button.classList.toggle("active", isActive);

        if (isActive) {
            button.setAttribute("aria-current", "page");
        } else {
            button.removeAttribute("aria-current");
        }
    });

    closeSidebar();

    if (pageId === "page-net-worth") {
        requestAnimationFrame(() => {
            if (netWorthChart) netWorthChart.resize();
        });
    }

    if (pageId === "page-savings-rate") {
        requestAnimationFrame(() => {
            if (savingsRateChart) savingsRateChart.resize();
        });
    }
}

function openSidebar() {
    document.body.classList.add("sidebar-open");

    const toggle = document.getElementById("sidebar-toggle");

    if (toggle) {
        toggle.setAttribute("aria-expanded", "true");
    }
}

function closeSidebar() {
    document.body.classList.remove("sidebar-open");

    const toggle = document.getElementById("sidebar-toggle");

    if (toggle) {
        toggle.setAttribute("aria-expanded", "false");
    }
}

function initializeNavigation() {
    const navButtons = document.querySelectorAll(".nav-link");
    const sidebarToggle = document.getElementById("sidebar-toggle");
    const sidebarBackdrop = document.getElementById("sidebar-backdrop");

    navButtons.forEach(button => {
        button.addEventListener("click", function() {
            const pageId = this.dataset.page;

            if (pageId) showPage(pageId);
        });
    });

    if (sidebarToggle) {
        sidebarToggle.addEventListener("click", function() {
            const isOpen = document.body.classList.contains("sidebar-open");

            if (isOpen) {
                closeSidebar();
            } else {
                openSidebar();
            }
        });
    }

    if (sidebarBackdrop) {
        sidebarBackdrop.addEventListener("click", closeSidebar);
    }

    const initialPage = document.getElementById("page-net-worth");

    if (initialPage) {
        showPage("page-net-worth");
    }
}

// =====================================
// IMPORTACIÓN DEL EXCEL
// =====================================

const excelFileInput = document.getElementById("excel-file");

if (excelFileInput) {
    excelFileInput.addEventListener("change", async function(event) {
        const file = event.target.files[0];

        if (!file) return;

        try {
            const buffer = await file.arrayBuffer();

            const workbook = XLSX.read(buffer, {
                type: "array",
                cellDates: true
            });

            const requiredSheets = [
                "Presupuestos",
                "Provisiones",
                "Patrimonio",
                "Movimientos"
            ];

            const missingSheets = requiredSheets.filter(
                name => !workbook.SheetNames.includes(name)
            );

            if (missingSheets.length > 0) {
                throw new Error(
                    "Faltan estas hojas: " + missingSheets.join(", ")
                );
            }

            function readSheet(name) {
                return XLSX.utils.sheet_to_json(
                    workbook.Sheets[name],
                    {
                        defval: "",
                        raw: true
                    }
                );
            }

            const budgetsRaw = readSheet("Presupuestos");
            const provisionsRaw = readSheet("Provisiones");
            const netWorthRaw = readSheet("Patrimonio");
            const movementsRaw = readSheet("Movimientos");

            // PRESUPUESTOS
            financialData.budgets = budgetsRaw.map(row => ({
                month: String(row.Mes || "").trim(),
                type: normalizeMovementType(row.Tipo),
                category: String(row["Categoría"] || "").trim(),
                budget: parseNumber(row.Presupuesto)
            })).filter(row => row.month && row.category);

            // PROVISIONES
            financialData.provisions = provisionsRaw.map(row => ({
                date: parseDate(row.Fecha),
                name: String(row["Provisión"] || "").trim(),
                type: String(row.Tipo || "").trim(),
                amount: parseNumber(row.Importe)
            })).filter(row => row.date && row.name);

            // PATRIMONIO
            financialData.netWorth = netWorthRaw.map(row => ({
                date: parseDate(row.Fecha),
                assets: parseNumber(row.Activos),
                liabilities: parseNumber(row.Pasivos),
                provisions: parseNumber(row.Provisiones)
            })).filter(row => row.date);

            // MOVIMIENTOS
            financialData.movements = movementsRaw.map(row => ({
                date: parseDate(row.Fecha),
                category: String(row["Categoría"] || "").trim(),
                description: String(row["Descripción"] || "").trim(),
                amount: parseNumber(row.Importe),
                type: normalizeMovementType(row.Tipo)
            })).filter(row => row.date && row.category);

            selectedProvisionName = null;
            selectedCategoryName = null;

            updateDashboard();

            const status = document.getElementById("import-status");

            if (status) {
                status.textContent = "Guardando información en Google Drive...";
            }

            await saveDriveData();

            if (status) {
                status.textContent =
                    `Archivo cargado y sincronizado: ${file.name}`;
            }

        } catch (error) {
            console.error("Error al importar o guardar Excel:", error);

            alert("No se pudo completar la operación: " + error.message);

            const status = document.getElementById("import-status");

            if (status) {
                status.textContent =
                    "Error al importar o sincronizar el archivo.";
            }

        } finally {
            event.target.value = "";
        }
    });
}

// =====================================
// PRESUPUESTO VS. GASTOS
// =====================================

function updateBudgets() {
    const month = getSelectedMonth();

    const budgets = financialData.budgets.filter(
        item => item.month === month && item.type === "Gasto"
    );

    const allMovements = financialData.movements.filter(
        item =>
            getMonthKey(item.date) === month &&
            item.type === "Gasto"
    );

    const loanToggle = document.getElementById("loan-toggle");
    const includeLoans = loanToggle ? loanToggle.checked : false;

    const summaryMovements = includeLoans
        ? allMovements
        : allMovements.filter(item => !isLoanCategory(item.category));

    const summaryBudgets = includeLoans
        ? budgets
        : budgets.filter(item => !isLoanCategory(item.category));

    const totalBudget = summaryBudgets.reduce(
        (sum, item) => sum + item.budget,
        0
    );

    const totalSpent = summaryMovements.reduce(
        (sum, item) => sum + item.amount,
        0
    );

    const totalAvailable = totalBudget - totalSpent;

    const budgetUsage = totalBudget > 0
        ? (totalSpent / totalBudget) * 100
        : 0;

    const totalBudgetElement = document.getElementById("total-budget");
    const totalSpentElement = document.getElementById("total-spent");
    const availableElement = document.getElementById("total-available");
    const usageElement = document.getElementById("budget-usage");

    if (totalBudgetElement) {
        totalBudgetElement.textContent = formatMoney(totalBudget);
    }

    if (totalSpentElement) {
        totalSpentElement.textContent = formatMoney(totalSpent);
    }

    if (availableElement) {
        availableElement.textContent = formatMoney(totalAvailable);
        availableElement.classList.toggle("negative", totalAvailable < 0);
    }

    if (usageElement) {
        usageElement.textContent = `${budgetUsage.toFixed(1)}%`;
        usageElement.classList.toggle("negative", budgetUsage > 100);
    }

    const list = document.getElementById("budget-list");

    if (!list) return;

    if (
        categoryDetailElement &&
        categoryDetailElement.parentElement === list
    ) {
        list.after(categoryDetailElement);
    }

    const categories = [...new Set([
        ...summaryBudgets.map(item => item.category),
        ...summaryMovements.map(item => item.category)
    ])];

    if (categories.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                Sin movimientos este mes.
            </div>
        `;

        selectedCategoryName = null;

        if (categoryDetailElement) {
            categoryDetailElement.hidden = true;
        }

        return;
    }

    const categoryData = categories.map(category => {
        const budget = summaryBudgets
            .filter(item => item.category === category)
            .reduce((sum, item) => sum + item.budget, 0);

        const spent = summaryMovements
            .filter(move => move.category === category)
            .reduce((sum, move) => sum + move.amount, 0);

        const available = budget - spent;
        const excess = Math.max(spent - budget, 0);

        const hasBudget = budget > 0;
        const isExceeded = hasBudget && spent > budget;
        const hasNoBudget = !hasBudget && spent > 0;

        let percentage = 0;
        let status = "green";

        if (hasNoBudget) {
            percentage = 100;
            status = "red";
        } else if (hasBudget) {
            percentage = Math.min((spent / budget) * 100, 100);

            if (percentage >= 100) {
                status = "red";
            } else if (percentage >= 75) {
                status = "yellow";
            }
        }

        return {
            category,
            budget,
            spent,
            available,
            excess,
            hasBudget,
            isExceeded,
            hasNoBudget,
            percentage,
            status
        };
    });

    categoryData.sort((a, b) => {
        if (a.isExceeded && !b.isExceeded) return -1;
        if (!a.isExceeded && b.isExceeded) return 1;

        if (a.isExceeded && b.isExceeded) {
            return b.excess - a.excess;
        }

        return b.spent - a.spent;
    });

    list.innerHTML = categoryData.map(item => `
        <div
            class="budget-item ${
                item.category === selectedCategoryName ? "selected" : ""
            }"
            data-category="${escapeHTML(item.category)}"
            role="button"
            tabindex="0"
            aria-pressed="${
                item.category === selectedCategoryName ? "true" : "false"
            }"
            title="Seleccionar para consultar movimientos"
        >
            <div class="item-top">
                <span class="item-name">
                    ${escapeHTML(item.category)}
                </span>

                <span class="item-amount">
                    <strong class="${
                        item.isExceeded || item.hasNoBudget ? "negative" : ""
                    }">
                        ${
                            item.hasBudget
                                ? formatMoney(item.available)
                                : formatMoney(item.spent)
                        }
                    </strong>

                    <span class="item-subtitle">
                        ${item.hasBudget ? "disponible" : "sin presupuesto"}
                    </span>
                </span>
            </div>

            <div class="progress-track">
                <div
                    class="progress-fill ${item.status}"
                    style="width: ${item.percentage}%"
                ></div>
            </div>

            <div class="item-top">
                <span class="item-subtitle">
                    ${formatMoney(item.spent)} gastados
                </span>

                <span class="item-subtitle">
                    ${
                        item.hasBudget
                            ? formatMoney(item.budget) + " presupuesto"
                            : "No asignado"
                    }
                </span>
            </div>

            ${
                item.isExceeded
                    ? `
                        <span class="item-subtitle negative">
                            Exceso: ${formatMoney(item.excess)}
                        </span>
                    `
                    : ""
            }
        </div>
    `).join("");

    const selectedItem = [...list.querySelectorAll("[data-category]")]
        .find(item => item.dataset.category === selectedCategoryName);

    if (selectedItem && categoryDetailElement) {
        renderCategoryDetail(selectedCategoryName);
        selectedItem.after(categoryDetailElement);

    } else {
        selectedCategoryName = null;

        if (categoryDetailElement) {
            categoryDetailElement.hidden = true;
            list.after(categoryDetailElement);
        }
    }
}

// =====================================
// DETALLE DE GASTOS POR CATEGORÍA
// =====================================

function renderCategoryDetail(category) {
    const detailElement = categoryDetailElement;

    if (!detailElement || !category) {
        hideCategoryDetail();
        return;
    }

    const month = getSelectedMonth();

    const movements = financialData.movements
        .filter(item =>
            item.type === "Gasto" &&
            item.category === category &&
            getMonthKey(item.date) === month
        )
        .sort((a, b) => a.date - b.date);

    const total = movements.reduce(
        (sum, item) => sum + item.amount,
        0
    );

    const nameElement = detailElement.querySelector("#category-detail-name");
    const subtitleElement = detailElement.querySelector("#category-detail-subtitle");
    const totalElement = detailElement.querySelector("#category-detail-total");
    const tbody = detailElement.querySelector("#category-movements-list");

    if (!nameElement || !subtitleElement || !totalElement || !tbody) {
        console.error("Faltan elementos HTML en category-detail.");
        return;
    }

    nameElement.textContent = `Movimientos: ${category}`;
    subtitleElement.textContent = `${movements.length} movimiento(s) en ${month}`;
    totalElement.textContent = formatMoney(total);

    if (movements.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="empty-state">
                    No hay movimientos registrados en esta categoría durante el mes seleccionado.
                </td>
            </tr>
        `;
    } else {
        tbody.innerHTML = movements.map(item => `
            <tr>
                <td>${formatDate(item.date)}</td>
                <td>${escapeHTML(item.description || "Sin descripción")}</td>
                <td class="amount-column">
                    <strong>${formatMoney(item.amount)}</strong>
                </td>
            </tr>
        `).join("");
    }

    detailElement.hidden = false;
}

function hideCategoryDetail() {
    if (categoryDetailElement) {
        categoryDetailElement.hidden = true;
    }
}

// =====================================
// SELECCIÓN DE CATEGORÍAS
// =====================================

const budgetListElement = document.getElementById("budget-list");

if (budgetListElement) {
    budgetListElement.addEventListener("click", function(event) {
        const item = event.target.closest("[data-category]");

        if (!item || !this.contains(item)) return;

        const category = item.dataset.category;

        selectedCategoryName =
            selectedCategoryName === category ? null : category;

        updateBudgets();
    });

    budgetListElement.addEventListener("keydown", function(event) {
        if (event.key !== "Enter" && event.key !== " ") return;

        const item = event.target.closest("[data-category]");

        if (!item || !this.contains(item)) return;

        event.preventDefault();

        const category = item.dataset.category;

        selectedCategoryName =
            selectedCategoryName === category ? null : category;

        updateBudgets();
    });
}

// =====================================
// TASAS DE AHORRO
// =====================================

// Lee el interruptor independiente de préstamos de esta página.
function shouldIncludeSavingsLoans() {
    const toggle = document.getElementById("savings-loan-toggle");

    return toggle ? toggle.checked : false;
}

// Calcula ingresos, gastos, ahorro y tasa de un mes.
function calculateSavingsData(
    month,
    includeLoans = shouldIncludeSavingsLoans()
) {
    const monthBudgets = financialData.budgets.filter(
        item => item.month === month
    );

    const monthMovements = financialData.movements.filter(
        item => getMonthKey(item.date) === month
    );

    // INGRESOS PRESUPUESTADOS
    const budgetedIncomeItems = monthBudgets.filter(
        item => item.type === "Ingreso"
    );

    const budgetedIncome = budgetedIncomeItems.reduce(
        (sum, item) => sum + item.budget,
        0
    );

    // GASTOS PRESUPUESTADOS
    const budgetedExpenseItems = monthBudgets.filter(
        item =>
            item.type === "Gasto" &&
            (includeLoans || !isLoanCategory(item.category))
    );

    const budgetedExpenses = budgetedExpenseItems.reduce(
        (sum, item) => sum + item.budget,
        0
    );

    // INGRESOS REALES
    const actualIncomeItems = monthMovements.filter(
        item => item.type === "Ingreso"
    );

    const actualIncome = actualIncomeItems.reduce(
        (sum, item) => sum + item.amount,
        0
    );

    // GASTOS REALES
    const actualExpenseItems = monthMovements.filter(
        item =>
            item.type === "Gasto" &&
            (includeLoans || !isLoanCategory(item.category))
    );

    const actualExpenses = actualExpenseItems.reduce(
        (sum, item) => sum + item.amount,
        0
    );

    // AHORRO
    const budgetedSavings = budgetedIncome - budgetedExpenses;
    const actualSavings = actualIncome - actualExpenses;

    // TASAS
    const budgetedRate = budgetedIncome > 0
        ? (budgetedSavings / budgetedIncome) * 100
        : null;

    const actualRate = actualIncome > 0
        ? (actualSavings / actualIncome) * 100
        : null;

    // DISPONIBILIDAD DE DATOS
    const hasBudgetedIncome = budgetedIncomeItems.length > 0;
    const hasBudgetedExpenses = budgetedExpenseItems.length > 0;

    const hasActualIncome = actualIncomeItems.length > 0;
    const hasActualExpenses = actualExpenseItems.length > 0;

    // DIFERENCIAS
    const incomeDifference =
        hasBudgetedIncome && hasActualIncome
            ? actualIncome - budgetedIncome
            : null;

    // En gastos, una diferencia positiva significa que gastaste menos.
    const expensesDifference =
        hasBudgetedExpenses && hasActualExpenses
            ? budgetedExpenses - actualExpenses
            : null;

    // Se conserva el criterio anterior para la comparación de ahorro.
    const savingsDifference =
        hasBudgetedIncome && hasActualIncome
            ? actualSavings - budgetedSavings
            : null;

    // Variaciones porcentuales respecto al presupuesto.
    const incomePercentageDifference =
        incomeDifference !== null && budgetedIncome !== 0
            ? (incomeDifference / Math.abs(budgetedIncome)) * 100
            : null;

    const expensesPercentageDifference =
        expensesDifference !== null && budgetedExpenses !== 0
            ? (expensesDifference / Math.abs(budgetedExpenses)) * 100
            : null;

    const savingsPercentageDifference =
        savingsDifference !== null && budgetedSavings !== 0
            ? (savingsDifference / Math.abs(budgetedSavings)) * 100
            : null;

    // Diferencia entre las tasas, expresada en puntos porcentuales.
    const savingsRateDifference =
        actualRate !== null && budgetedRate !== null
            ? actualRate - budgetedRate
            : null;

    return {
        month,

        budgetedIncome,
        budgetedExpenses,
        budgetedSavings,
        budgetedRate,

        actualIncome,
        actualExpenses,
        actualSavings,
        actualRate,

        hasBudgetedIncome,
        hasBudgetedExpenses,
        hasActualIncome,
        hasActualExpenses,

        incomeDifference,
        incomePercentageDifference,

        expensesDifference,
        expensesPercentageDifference,

        savingsDifference,
        savingsPercentageDifference,

        savingsRateDifference
    };
}

// =====================================
// COLORES Y FORMATO DE COMPARACIONES
// =====================================

// Asigna color según el resultado de una comparación.
function setSavingsComparisonColor(element, value) {
    if (!element) return;

    element.classList.remove(
        "positive",
        "negative",
        "neutral"
    );

    if (
        value === null ||
        value === undefined ||
        !Number.isFinite(value)
    ) {
        element.classList.add("neutral");
        return;
    }

    if (value > 0) {
        element.classList.add("positive");
    } else if (value < 0) {
        element.classList.add("negative");
    } else {
        element.classList.add("neutral");
    }
}

// Actualiza una comparación monetaria.
function updateMoneyComparison(elementId, value) {
    const element = document.getElementById(elementId);

    if (!element) return;

    if (value === null || !Number.isFinite(value)) {
        element.textContent = "No disponible";
        setSavingsComparisonColor(element, null);
        return;
    }

    element.textContent =
        `${value > 0 ? "+" : ""}${formatMoney(value)}`;

    setSavingsComparisonColor(element, value);
}

// Actualiza una comparación porcentual.
function updatePercentageComparison(elementId, value) {
    const element = document.getElementById(elementId);

    if (!element) return;

    if (value === null || !Number.isFinite(value)) {
        element.textContent = "No disponible";
        setSavingsComparisonColor(element, null);
        return;
    }

    element.textContent =
        `${value > 0 ? "+" : ""}${value.toFixed(1)}% vs. presupuesto`;

    setSavingsComparisonColor(element, value);
}

// Actualiza una diferencia expresada en puntos porcentuales.
function updatePointsComparison(elementId, value) {
    const element = document.getElementById(elementId);

    if (!element) return;

    if (value === null || !Number.isFinite(value)) {
        element.textContent = "No disponible";
        setSavingsComparisonColor(element, null);
        return;
    }

    element.textContent =
        `${value > 0 ? "+" : ""}${value.toFixed(1)} puntos porcentuales`;

    setSavingsComparisonColor(element, value);
}

// =====================================
// ACTUALIZAR TARJETAS DE TASAS DE AHORRO
// =====================================

function updateSavingsRates() {
    const month = getSelectedMonth();

    if (!month) return;

    const data = calculateSavingsData(month);

    // =====================================
    // INDICADORES REALES
    // =====================================

    const realIncomeElement = document.getElementById(
        "savings-real-income"
    );

    const realExpensesElement = document.getElementById(
        "savings-real-expenses"
    );

    const realAmountElement = document.getElementById(
        "savings-real-amount"
    );

    const realRateElement = document.getElementById(
        "savings-real-rate"
    );

    if (realIncomeElement) {
        realIncomeElement.textContent = formatMoney(data.actualIncome);
    }

    if (realExpensesElement) {
        realExpensesElement.textContent = formatMoney(data.actualExpenses);
    }

    if (realAmountElement) {
        realAmountElement.textContent = formatMoney(data.actualSavings);

        realAmountElement.classList.toggle(
            "negative",
            data.actualSavings < 0
        );
    }

    if (realRateElement) {
        realRateElement.textContent = formatPercentage(data.actualRate);

        realRateElement.classList.toggle(
            "negative",
            data.actualRate !== null && data.actualRate < 0
        );
    }

    // =====================================
    // INDICADORES PRESUPUESTADOS
    // =====================================

    const budgetIncomeElement = document.getElementById(
        "savings-budget-income"
    );

    const budgetExpensesElement = document.getElementById(
        "savings-budget-expenses"
    );

    const budgetAmountElement = document.getElementById(
        "savings-budget-amount"
    );

    const budgetRateElement = document.getElementById(
        "savings-budget-rate"
    );

    if (budgetIncomeElement) {
        budgetIncomeElement.textContent = formatMoney(data.budgetedIncome);
    }

    if (budgetExpensesElement) {
        budgetExpensesElement.textContent = formatMoney(data.budgetedExpenses);
    }

    if (budgetAmountElement) {
        budgetAmountElement.textContent = formatMoney(data.budgetedSavings);

        budgetAmountElement.classList.toggle(
            "negative",
            data.budgetedSavings < 0
        );
    }

    if (budgetRateElement) {
        budgetRateElement.textContent = formatPercentage(data.budgetedRate);

        budgetRateElement.classList.toggle(
            "negative",
            data.budgetedRate !== null && data.budgetedRate < 0
        );
    }

    // =====================================
    // TARJETA 1: INGRESOS
    // =====================================

    const incomeRealElement = document.getElementById(
        "savings-income-real"
    );

    if (incomeRealElement) {
        incomeRealElement.textContent = formatMoney(data.actualIncome);
    }

    updateMoneyComparison(
        "income-budget-difference",
        data.incomeDifference
    );

    updatePercentageComparison(
        "income-budget-percentage-difference",
        data.incomePercentageDifference
    );

    // =====================================
    // TARJETA 2: GASTOS
    // =====================================

    const expensesRealElement = document.getElementById(
        "savings-expenses-real"
    );

    if (expensesRealElement) {
        expensesRealElement.textContent = formatMoney(data.actualExpenses);
    }

    updateMoneyComparison(
        "expenses-budget-difference",
        data.expensesDifference
    );

    updatePercentageComparison(
        "expenses-budget-percentage-difference",
        data.expensesPercentageDifference
    );

    // =====================================
    // TARJETA 3: AHORRO
    // =====================================

    const savingsRealElement = document.getElementById(
        "savings-real-comparison"
    );

    if (savingsRealElement) {
        savingsRealElement.textContent = formatMoney(data.actualSavings);
    }

    updateMoneyComparison(
        "savings-rate-difference",
        data.savingsDifference
    );

    updatePercentageComparison(
        "savings-budget-percentage-difference",
        data.savingsPercentageDifference
    );

    // =====================================
    // TARJETA 4: TASA DE AHORRO
    // =====================================

    const savingsRateRealElement = document.getElementById(
        "savings-rate-real-comparison"
    );

    if (savingsRateRealElement) {
        savingsRateRealElement.textContent = formatPercentage(data.actualRate);

        savingsRateRealElement.classList.toggle(
            "negative",
            data.actualRate !== null && data.actualRate < 0
        );
    }

    updatePointsComparison(
        "savings-rate-percentage-difference",
        data.savingsRateDifference
    );

    // ACTUALIZAR GRÁFICA
    updateSavingsRateChart();
}

// =====================================
// GRÁFICA DE TASAS DE AHORRO
// =====================================

function updateSavingsRateChart() {
    const canvas = document.getElementById("savings-rate-chart");

    if (!canvas || typeof Chart === "undefined") return;

    const includeLoans = shouldIncludeSavingsLoans();

    const availableMonths = new Set();

    financialData.budgets.forEach(item => {
        if (item.month && /^\d{4}-\d{2}$/.test(item.month)) {
            availableMonths.add(item.month);
        }
    });

    financialData.movements.forEach(item => {
        if (item.date) {
            availableMonths.add(getMonthKey(item.date));
        }
    });

    const selectedMonth = getSelectedMonth();

    if (selectedMonth) {
        availableMonths.add(selectedMonth);
    }

    const months = [...availableMonths]
        .sort()
        .slice(-12);

    const chartData = months.map(month =>
        calculateSavingsData(month, includeLoans)
    );

    const labels = chartData.map(item => {
        const [year, month] = item.month.split("-").map(Number);

        return new Date(year, month - 1, 1).toLocaleDateString(
            "es-MX",
            {
                month: "short",
                year: "2-digit"
            }
        );
    });

    const actualRates = chartData.map(item => item.actualRate);
    const budgetRates = chartData.map(item => item.budgetedRate);

    if (savingsRateChart) {
        savingsRateChart.destroy();
    }

    savingsRateChart = new Chart(canvas.getContext("2d"), {
        type: "line",

        data: {
            labels,

            datasets: [
                {
                    label: "Tasa real",
                    data: actualRates,
                    borderColor: "#2563eb",
                    backgroundColor: "rgba(37, 99, 235, 0.10)",
                    borderWidth: 2,
                    tension: 0.3,
                    spanGaps: false,
                    pointRadius: 3,
                    pointHoverRadius: 5
                },
                {
                    label: "Tasa presupuestada",
                    data: budgetRates,
                    borderColor: "#16a34a",
                    backgroundColor: "rgba(22, 163, 74, 0.08)",
                    borderWidth: 2,
                    borderDash: [6, 4],
                    tension: 0.3,
                    spanGaps: false,
                    pointRadius: 3,
                    pointHoverRadius: 5
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                mode: "index",
                intersect: false
            },

            plugins: {
                legend: {
                    display: true,
                    position: "bottom"
                },

                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const value = context.raw;

                            return `${context.dataset.label}: ${
                                value === null || value === undefined
                                    ? "No disponible"
                                    : `${value.toFixed(1)}%`
                            }`;
                        }
                    }
                }
            },

            scales: {
                y: {
                    ticks: {
                        callback: function(value) {
                            return `${value}%`;
                        }
                    }
                }
            }
        }
    });
}

// =====================================
// PROVISIONES
// =====================================

function updateProvisions() {
    const month = getSelectedMonth();

    if (!month) return;

    const monthStart = getMonthStart(month);
    const monthEnd = getMonthEnd(month);

    const list = document.getElementById("provision-list");

    if (!list) return;

    if (
        provisionDetailElement &&
        provisionDetailElement.parentElement === list
    ) {
        list.after(provisionDetailElement);
    }

    const movementsUntilMonthEnd = financialData.provisions.filter(
        item => item.date <= monthEnd
    );

    const monthMovements = financialData.provisions.filter(
        item =>
            item.date >= monthStart &&
            item.date <= monthEnd
    );

    const names = [...new Set(
        movementsUntilMonthEnd.map(item => item.name)
    )];

    const provisionBalances = names.map(name => {
        const historicalItems = movementsUntilMonthEnd.filter(
            item => item.name === name
        );

        const currentMonthItems = monthMovements.filter(
            item => item.name === name
        );

        const balance = historicalItems.reduce((sum, item) => {
            const type = normalizeProvisionType(item.type);

            if (
                type === "saldo inicial" ||
                type === "aportacion"
            ) {
                return sum + item.amount;
            }

            if (type === "compra") {
                return sum - item.amount;
            }

            return sum;
        }, 0);

        const contributions = currentMonthItems
            .filter(item =>
                normalizeProvisionType(item.type) === "aportacion"
            )
            .reduce((sum, item) => sum + item.amount, 0);

        const purchases = currentMonthItems
            .filter(item =>
                normalizeProvisionType(item.type) === "compra"
            )
            .reduce((sum, item) => sum + item.amount, 0);

        return {
            name,
            balance,
            contributions,
            purchases
        };
    });

    provisionBalances.sort((a, b) => a.balance - b.balance);

    const totalReserved = provisionBalances.reduce(
        (sum, item) => sum + item.balance,
        0
    );

    const totalReservedElement = document.getElementById("total-reserved");
    const provisionCountElement = document.getElementById("provision-count");

    if (totalReservedElement) {
        totalReservedElement.textContent = formatMoney(totalReserved);
    }

    if (provisionCountElement) {
        provisionCountElement.textContent = provisionBalances.length;
    }

    if (provisionBalances.length === 0) {
        selectedProvisionName = null;

        list.innerHTML = `
            <div class="empty-state">
                No hay provisiones registradas.
            </div>
        `;

        updateProvisionDetail(null);

        if (provisionDetailElement) {
            list.after(provisionDetailElement);
        }

        return;
    }

    const selectedExists = provisionBalances.some(
        item => item.name === selectedProvisionName
    );

    if (!selectedExists) {
        selectedProvisionName = null;
    }

    list.innerHTML = provisionBalances.map(item => `
        <button
            type="button"
            class="provision-item ${
                item.name === selectedProvisionName ? "selected" : ""
            }"
            data-provision="${escapeHTML(item.name)}"
            aria-pressed="${
                item.name === selectedProvisionName ? "true" : "false"
            }"
        >
            <div class="item-top">
                <span class="item-name">
                    ${escapeHTML(item.name)}
                </span>

                <strong class="${item.balance < 0 ? "negative" : ""}">
                    ${formatMoney(item.balance)}
                </strong>
            </div>

            <span class="item-subtitle">
                Saldo disponible de esta provisión
            </span>
        </button>
    `).join("");

    const selectedProvision = provisionBalances.find(
        item => item.name === selectedProvisionName
    );

    if (selectedProvision && provisionDetailElement) {
        updateProvisionDetail(selectedProvision);

        const selectedButton = [...list.querySelectorAll("[data-provision]")]
            .find(button =>
                button.dataset.provision === selectedProvisionName
            );

        if (selectedButton) {
            selectedButton.after(provisionDetailElement);
        }

    } else {
        updateProvisionDetail(null);

        if (provisionDetailElement) {
            list.after(provisionDetailElement);
        }
    }
}

// =====================================
// DETALLE E HISTORIAL DE PROVISIONES
// =====================================

function updateProvisionDetail(item) {
    const detailElement = provisionDetailElement;

    if (!detailElement) return;

    const nameElement = detailElement.querySelector("#provision-detail-name");
    const balanceElement = detailElement.querySelector("#provision-detail-balance");
    const contributionsElement = detailElement.querySelector("#provision-detail-contributions");
    const purchasesElement = detailElement.querySelector("#provision-detail-purchases");

    if (
        !nameElement ||
        !balanceElement ||
        !contributionsElement ||
        !purchasesElement
    ) {
        console.error("Faltan elementos HTML en provision-detail.");
        return;
    }

    if (!item) {
        detailElement.hidden = true;

        nameElement.textContent = "Selecciona una provisión";
        balanceElement.textContent = formatMoney(0);
        contributionsElement.textContent = formatMoney(0);
        purchasesElement.textContent = formatMoney(0);

        renderProvisionMovements(null);
        return;
    }

    nameElement.textContent = item.name;
    balanceElement.textContent = formatMoney(item.balance);
    contributionsElement.textContent = formatMoney(item.contributions);
    purchasesElement.textContent = formatMoney(item.purchases);

    renderProvisionMovements(item.name);

    detailElement.hidden = false;
}

function renderProvisionMovements(provisionName) {
    const tbody = provisionDetailElement
        ? provisionDetailElement.querySelector("#provision-movements-list")
        : null;

    if (!tbody) return;

    if (!provisionName) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="empty-state">
                    Selecciona una provisión para consultar sus movimientos.
                </td>
            </tr>
        `;
        return;
    }

    const month = getSelectedMonth();

    const movements = financialData.provisions
        .filter(item =>
            item.name === provisionName &&
            getMonthKey(item.date) === month &&
            (
                normalizeProvisionType(item.type) === "aportacion" ||
                normalizeProvisionType(item.type) === "compra"
            )
        )
        .sort((a, b) => a.date - b.date);

    if (movements.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="empty-state">
                    No hay aportaciones ni compras registradas para esta provisión durante el mes seleccionado.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = movements.map(item => {
        const type = normalizeProvisionType(item.type);
        const isPurchase = type === "compra";

        const amount = isPurchase
            ? -Math.abs(item.amount)
            : Math.abs(item.amount);

        const typeLabel = isPurchase ? "Compra" : "Aportación";

        return `
            <tr>
                <td>${formatDate(item.date)}</td>

                <td>
                    <span class="provision-movement-type ${
                        isPurchase ? "purchase" : "contribution"
                    }">
                        ${typeLabel}
                    </span>
                </td>

                <td class="amount-column">
                    <strong class="${isPurchase ? "negative" : "positive"}">
                        ${formatMoney(amount)}
                    </strong>
                </td>
            </tr>
        `;
    }).join("");
}

// =====================================
// SELECCIÓN DE PROVISIONES
// =====================================

const provisionListElement = document.getElementById("provision-list");

if (provisionListElement) {
    provisionListElement.addEventListener("click", function(event) {
        const button = event.target.closest("[data-provision]");

        if (!button || !this.contains(button)) return;

        const provisionName = button.dataset.provision;

        selectedProvisionName =
            selectedProvisionName === provisionName
                ? null
                : provisionName;

        updateProvisions();
    });
}

// =====================================
// FORTUNA NETA
// =====================================

function calculateNetWorth(item, includeProvisions) {
    const base = item.assets - item.liabilities;

    return includeProvisions
        ? base
        : base - item.provisions;
}

function updateNetWorth() {
    const month = getSelectedMonth();

    if (!month) return;

    const monthEnd = getMonthEnd(month);

    const [year, monthNumber] = month.split("-").map(Number);

    const previousMonthEnd = new Date(
        year,
        monthNumber - 1,
        0,
        23,
        59,
        59,
        999
    );

    const history = financialData.netWorth
        .filter(item => item.date <= monthEnd)
        .sort((a, b) => a.date - b.date);

    const previousHistory = history.filter(
        item => item.date <= previousMonthEnd
    );

    const toggle = document.getElementById("provision-toggle");
    const includeProvisions = toggle ? toggle.checked : false;

    const current = history.length > 0
        ? history[history.length - 1]
        : null;

    const previous = previousHistory.length > 0
        ? previousHistory[previousHistory.length - 1]
        : null;

    if (!current) {
        const valueElement = document.getElementById("net-worth-value");
        const assetsElement = document.getElementById("total-assets");
        const liabilitiesElement = document.getElementById("total-liabilities");
        const provisionsElement = document.getElementById("net-worth-provisions");

        if (valueElement) valueElement.textContent = formatMoney(0);
        if (assetsElement) assetsElement.textContent = formatMoney(0);
        if (liabilitiesElement) liabilitiesElement.textContent = formatMoney(0);
        if (provisionsElement) provisionsElement.textContent = formatMoney(0);

        resetNetWorthIndicators();
        drawNetWorthChart([]);

        return;
    }

    const currentValue = calculateNetWorth(current, includeProvisions);

    document.getElementById("net-worth-value").textContent =
        formatMoney(currentValue);

    document.getElementById("total-assets").textContent =
        formatMoney(current.assets);

    document.getElementById("total-liabilities").textContent =
        formatMoney(current.liabilities);

    document.getElementById("net-worth-provisions").textContent =
        formatMoney(current.provisions);

    if (previous) {
        const previousValue = calculateNetWorth(previous, includeProvisions);
        const monthlyChange = currentValue - previousValue;

        const monthlyPercentage = previousValue !== 0
            ? (monthlyChange / Math.abs(previousValue)) * 100
            : null;

        setIndicator("net-worth-monthly-change", monthlyChange);

        const monthlyPercentElement = document.getElementById(
            "net-worth-monthly-percent"
        );

        if (monthlyPercentElement) {
            monthlyPercentElement.textContent = monthlyPercentage !== null
                ? `${monthlyPercentage.toFixed(2)}% respecto al mes anterior`
                : "Sin base para calcular porcentaje";
        }

        updateTrend(monthlyChange);

    } else {
        const changeElement = document.getElementById(
            "net-worth-monthly-change"
        );

        const percentElement = document.getElementById(
            "net-worth-monthly-percent"
        );

        if (changeElement) changeElement.textContent = "Sin datos";

        if (percentElement) {
            percentElement.textContent =
                "No existe un registro del mes anterior";
        }

        updateTrend(null);
    }

    const firstRecord = history[0];

    const firstValue = calculateNetWorth(firstRecord, includeProvisions);
    const accumulatedChange = currentValue - firstValue;

    const accumulatedPercentage = firstValue !== 0
        ? (accumulatedChange / Math.abs(firstValue)) * 100
        : null;

    setIndicator("net-worth-accumulated-change", accumulatedChange);

    const accumulatedPercentElement = document.getElementById(
        "net-worth-accumulated-percent"
    );

    if (accumulatedPercentElement) {
        accumulatedPercentElement.textContent = accumulatedPercentage !== null
            ? `${accumulatedPercentage.toFixed(2)}% desde el primer registro`
            : "Sin base para calcular porcentaje";
    }

    const historicalValues = history.map(item => ({
        date: item.date,
        value: calculateNetWorth(item, includeProvisions)
    }));

    const maximumRecord = historicalValues.reduce(
        (maximum, item) =>
            item.value > maximum.value ? item : maximum,
        historicalValues[0]
    );

    const maximumElement = document.getElementById("net-worth-maximum");
    const maximumDateElement = document.getElementById("net-worth-maximum-date");

    if (maximumElement) {
        maximumElement.textContent = formatMoney(maximumRecord.value);
    }

    if (maximumDateElement) {
        maximumDateElement.textContent = maximumRecord.date.toLocaleDateString(
            "es-MX",
            {
                month: "long",
                year: "numeric"
            }
        );
    }

    drawNetWorthChart(history);
}

// =====================================
// GRÁFICA DE FORTUNA NETA
// =====================================

function drawNetWorthChart(history) {
    const canvas = document.getElementById("net-worth-chart");

    if (!canvas || typeof Chart === "undefined") return;

    const ctx = canvas.getContext("2d");

    const toggle = document.getElementById("provision-toggle");
    const includeProvisions = toggle ? toggle.checked : false;

    const labels = history.map(item =>
        item.date.toLocaleDateString("es-MX", {
            month: "short",
            year: "numeric"
        })
    );

    const dates = history.map(item => item.date);

    const values = history.map(item =>
        calculateNetWorth(item, includeProvisions)
    );

    if (netWorthChart) {
        netWorthChart.destroy();
    }

    netWorthChart = new Chart(ctx, {
        type: "line",

        data: {
            labels,

            datasets: [{
                label: "Fortuna neta",
                data: values,
                borderColor: "#2563eb",
                backgroundColor: "rgba(37, 99, 235, 0.10)",
                borderWidth: 2,
                fill: true,
                tension: 0.3,
                pointRadius: 3,
                pointHoverRadius: 5
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                mode: "index",
                intersect: false
            },

            plugins: {
                legend: {
                    display: false
                },

                tooltip: {
                    callbacks: {
                        title: function(context) {
                            const index = context[0].dataIndex;
                            return formatDate(dates[index]);
                        },

                        label: function(context) {
                            return formatMoney(context.raw);
                        }
                    }
                }
            },

            scales: {
                y: {
                    beginAtZero: false,

                    ticks: {
                        callback: function(value) {
                            return formatMoney(value);
                        }
                    }
                }
            }
        }
    });
}

// =====================================
// INDICADORES POSITIVOS Y NEGATIVOS
// =====================================

function setIndicator(id, value) {
    const element = document.getElementById(id);

    if (!element) return;

    element.textContent =
        `${value > 0 ? "+" : ""}${formatMoney(value)}`;

    element.classList.remove("positive", "negative");

    if (value > 0) {
        element.classList.add("positive");
    } else if (value < 0) {
        element.classList.add("negative");
    }
}

function updateTrend(change) {
    const trend = document.getElementById("net-worth-trend");

    const description = document.getElementById(
        "net-worth-trend-description"
    );

    if (!trend || !description) return;

    trend.classList.remove("positive", "negative");

    if (change === null) {
        trend.textContent = "Sin datos";
        description.textContent = "No hay comparación disponible";
        return;
    }

    if (change > 0) {
        trend.textContent = "Creciendo";
        description.textContent =
            "Tu patrimonio aumentó respecto al mes anterior";

        trend.classList.add("positive");

    } else if (change < 0) {
        trend.textContent = "Disminuyendo";
        description.textContent =
            "Tu patrimonio disminuyó respecto al mes anterior";

        trend.classList.add("negative");

    } else {
        trend.textContent = "Estable";
        description.textContent =
            "Sin variación respecto al mes anterior";
    }
}

function resetNetWorthIndicators() {
    const ids = [
        "net-worth-monthly-change",
        "net-worth-accumulated-change",
        "net-worth-maximum"
    ];

    ids.forEach(id => {
        const element = document.getElementById(id);

        if (!element) return;

        element.textContent = formatMoney(0);
        element.classList.remove("positive", "negative");
    });

    const monthlyPercent = document.getElementById("net-worth-monthly-percent");
    const accumulatedPercent = document.getElementById("net-worth-accumulated-percent");
    const maximumDate = document.getElementById("net-worth-maximum-date");
    const trend = document.getElementById("net-worth-trend");
    const trendDescription = document.getElementById("net-worth-trend-description");

    if (monthlyPercent) monthlyPercent.textContent = "Sin registros";
    if (accumulatedPercent) accumulatedPercent.textContent = "Sin registros";
    if (maximumDate) maximumDate.textContent = "Sin registros";
    if (trend) trend.textContent = "Sin datos";
    if (trendDescription) trendDescription.textContent = "Esperando registros";
}

// =====================================
// SEGURIDAD BÁSICA PARA TEXTO DEL EXCEL
// =====================================

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

// =====================================
// ACTUALIZAR TODO EL DASHBOARD
// =====================================

function updateDashboard() {
    updateLastUpdateDate();
    updateBudgets();
    updateProvisions();
    updateNetWorth();
    updateSavingsRates();
}

// =====================================
// GOOGLE DRIVE: CARGAR DATOS
// =====================================

async function loadDriveData() {
    const status = document.getElementById("import-status");

    try {
        if (status) {
            status.textContent = "Cargando datos desde Google Drive...";
        }

        const response = await fetch("/api/drive/read", {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error(`Error al leer Drive: ${response.status}`);
        }

        const result = await response.json();
        const data = result.data || result;

        if (
            !Array.isArray(data.budgets) ||
            !Array.isArray(data.movements) ||
            !Array.isArray(data.provisions) ||
            !Array.isArray(data.netWorth)
        ) {
            throw new Error("La estructura de datos recibida no es válida.");
        }

        // Se conservan los campos originales y se agrega Tipo.
        // Los registros antiguos sin Tipo se consideran gastos.
        financialData.budgets = data.budgets.map(item => ({
            ...item,
            month: String(item.month || "").trim(),
            type: normalizeMovementType(item.type),
            category: String(item.category || "").trim(),
            budget: parseNumber(item.budget)
        }));

        financialData.movements = data.movements.map(item => ({
            ...item,
            date: parseDate(item.date),
            category: String(item.category || "").trim(),
            description: String(item.description || ""),
            amount: parseNumber(item.amount),
            type: normalizeMovementType(item.type)
        })).filter(item => item.date && item.category);

        financialData.provisions = data.provisions.map(item => ({
            ...item,
            date: parseDate(item.date),
            name: String(item.name || "").trim(),
            type: String(item.type || "").trim(),
            amount: parseNumber(item.amount)
        })).filter(item => item.date && item.name);

        financialData.netWorth = data.netWorth.map(item => ({
            ...item,
            date: parseDate(item.date),
            assets: parseNumber(item.assets),
            liabilities: parseNumber(item.liabilities),
            provisions: parseNumber(item.provisions)
        })).filter(item => item.date);

        selectedProvisionName = null;
        selectedCategoryName = null;

        updateDashboard();

        if (status) {
            status.textContent =
                "Datos sincronizados correctamente con Google Drive.";
        }

    } catch (error) {
        console.error("Error al cargar Google Drive:", error);

        if (status) {
            status.textContent =
                "No se pudieron cargar los datos de Google Drive.";
        }
    }
}

// =====================================
// GOOGLE DRIVE: GUARDAR DATOS
// =====================================

async function saveDriveData() {
    const response = await fetch("/api/drive/save", {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(financialData)
    });

    if (!response.ok) {
        const error = await response.text();

        throw new Error(
            "No se pudieron guardar los datos en Drive: " + error
        );
    }

    return true;
}

// =====================================
// CONTROLES
// =====================================

const selectedMonthElement = document.getElementById("selected-month");
const provisionToggleElement = document.getElementById("provision-toggle");
const loanToggleElement = document.getElementById("loan-toggle");
const savingsLoanToggleElement = document.getElementById("savings-loan-toggle");

if (selectedMonthElement) {
    selectedMonthElement.addEventListener("change", updateDashboard);
}

if (provisionToggleElement) {
    provisionToggleElement.addEventListener("change", updateNetWorth);
}

if (loanToggleElement) {
    loanToggleElement.addEventListener("change", updateBudgets);
}

// INTERRUPTOR INDEPENDIENTE DE PRÉSTAMOS EN TASAS DE AHORRO
if (savingsLoanToggleElement) {
    savingsLoanToggleElement.addEventListener("change", updateSavingsRates);
}

// =====================================
// INICIALIZACIÓN
// =====================================

function initializeDashboard() {
    const today = new Date();

    const currentDateElement = document.getElementById("current-date");

    if (currentDateElement) {
        currentDateElement.textContent =
            today.toLocaleDateString("es-MX", {
                day: "numeric",
                month: "long",
                year: "numeric"
            });
    }

    if (selectedMonthElement) {
        selectedMonthElement.value = getMonthKey(today);
    }

    updateDashboard();
    initializeNavigation();
}

initializeDashboard();

// RECUPERAR INFORMACIÓN GUARDADA EN GOOGLE DRIVE
loadDriveData();
