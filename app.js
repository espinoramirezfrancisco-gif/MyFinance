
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
let selectedProvisionName = null;
let selectedCategoryName = null;

// REFERENCIAS PERMANENTES A LOS DETALLES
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

function updateLastUpdateDate() {
    const element = document.getElementById("last-update-date");

    if (!element) return;

    if (!financialData.netWorth || financialData.netWorth.length === 0) {
        element.textContent = "Sin registros";
        return;
    }

    const latestDate = financialData.netWorth.reduce(
        (latest, item) => {
            return item.date > latest ? item.date : latest;
        },
        financialData.netWorth[0].date
    );

    element.textContent = formatDate(latestDate);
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

    // Mostrar únicamente la página seleccionada
    pages.forEach(page => {
        page.hidden = page.id !== pageId;
    });

    // Actualizar botón activo
    navButtons.forEach(button => {
        const isActive = button.dataset.page === pageId;

        button.classList.toggle("active", isActive);

        if (isActive) {
            button.setAttribute("aria-current", "page");
        } else {
            button.removeAttribute("aria-current");
        }
    });

    // Cerrar menú móvil
    closeSidebar();

    // Redimensionar gráfica al mostrar Patrimonio
    if (pageId === "page-net-worth") {
        requestAnimationFrame(() => {
            if (netWorthChart) {
                netWorthChart.resize();
            }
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

    // Navegación entre módulos
    navButtons.forEach(button => {
        button.addEventListener("click", function() {
            const pageId = this.dataset.page;

            if (pageId) {
                showPage(pageId);
            }
        });
    });

    // Abrir y cerrar menú móvil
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

    // Cerrar menú al pulsar el fondo
    if (sidebarBackdrop) {
        sidebarBackdrop.addEventListener("click", closeSidebar);
    }

    // Estado inicial: Patrimonio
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
    excelFileInput.addEventListener(
        "change",
        async function(event) {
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

                financialData.budgets = budgetsRaw.map(row => ({
                    month: String(row.Mes).trim(),
                    category: String(row["Categoría"]).trim(),
                    budget: parseNumber(row.Presupuesto)
                })).filter(row => row.month && row.category);

                financialData.provisions = provisionsRaw.map(row => ({
                    date: parseDate(row.Fecha),
                    name: String(row["Provisión"]).trim(),
                    type: String(row.Tipo).trim(),
                    amount: parseNumber(row.Importe)
                })).filter(row => row.date && row.name);

                financialData.netWorth = netWorthRaw.map(row => ({
                    date: parseDate(row.Fecha),
                    assets: parseNumber(row.Activos),
                    liabilities: parseNumber(row.Pasivos),
                    provisions: parseNumber(row.Provisiones)
                })).filter(row => row.date);

                financialData.movements = movementsRaw.map(row => ({
                    date: parseDate(row.Fecha),
                    category: String(row["Categoría"]).trim(),
                    description: String(row["Descripción"]).trim(),
                    amount: parseNumber(row.Importe)
                })).filter(row => row.date && row.category);

                selectedProvisionName = null;
                selectedCategoryName = null;

                updateDashboard();

                document.getElementById("import-status").textContent =
                    "Guardando información en Google Drive...";

                await saveDriveData();

                document.getElementById("import-status").textContent =
                    `Archivo cargado y sincronizado: ${file.name}`;

            } catch (error) {
                console.error("Error al importar o guardar Excel:", error);

                alert("No se pudo completar la operación: " + error.message);

                document.getElementById("import-status").textContent =
                    "Error al importar o sincronizar el archivo.";
            } finally {
                event.target.value = "";
            }
        }
    );
}

// =====================================
// RESUMEN RÁPIDO Y PRESUPUESTOS
// =====================================

function updateBudgets() {
    const month = getSelectedMonth();

    const budgets = financialData.budgets.filter(
        item => item.month === month
    );

    const allMovements = financialData.movements.filter(
        item => getMonthKey(item.date) === month
    );

    const loanToggle = document.getElementById("loan-toggle");
    const includeLoans = loanToggle ? loanToggle.checked : false;

    const summaryMovements = includeLoans
        ? allMovements
        : allMovements.filter(item => !isLoanCategory(item.category));

    const totalBudget = budgets.reduce(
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
        ...budgets.map(item => item.category),
        ...allMovements.map(item => item.category)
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
        const budget = budgets
            .filter(item => item.category === category)
            .reduce((sum, item) => sum + item.budget, 0);

        const spent = allMovements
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
                        item.isExceeded || item.hasNoBudget
                            ? "negative"
                            : ""
                    }">
                        ${
                            item.hasBudget
                                ? formatMoney(item.available)
                                : formatMoney(item.spent)
                        }
                    </strong>

                    <span class="item-subtitle">
                        ${
                            item.hasBudget
                                ? "disponible"
                                : "sin presupuesto"
                        }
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

    subtitleElement.textContent =
        `${movements.length} movimiento(s) en ${month}`;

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
    budgetListElement.addEventListener(
        "click",
        function(event) {
            const item = event.target.closest("[data-category]");

            if (!item || !this.contains(item)) return;

            const category = item.dataset.category;

            selectedCategoryName =
                selectedCategoryName === category ? null : category;

            updateBudgets();
        }
    );

    budgetListElement.addEventListener(
        "keydown",
        function(event) {
            if (event.key !== "Enter" && event.key !== " ") return;

            const item = event.target.closest("[data-category]");

            if (!item || !this.contains(item)) return;

            event.preventDefault();

            const category = item.dataset.category;

            selectedCategoryName =
                selectedCategoryName === category ? null : category;

            updateBudgets();
        }
    );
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

    provisionBalances.sort(
        (a, b) => a.balance - b.balance
    );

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

        const typeLabel = isPurchase
            ? "Compra"
            : "Aportación";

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
    provisionListElement.addEventListener(
        "click",
        function(event) {
            const button = event.target.closest("[data-provision]");

            if (!button || !this.contains(button)) return;

            const provisionName = button.dataset.provision;

            selectedProvisionName =
                selectedProvisionName === provisionName
                    ? null
                    : provisionName;

            updateProvisions();
        }
    );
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

    const currentValue = calculateNetWorth(
        current,
        includeProvisions
    );

    document.getElementById("net-worth-value").textContent =
        formatMoney(currentValue);

    document.getElementById("total-assets").textContent =
        formatMoney(current.assets);

    document.getElementById("total-liabilities").textContent =
        formatMoney(current.liabilities);

    document.getElementById("net-worth-provisions").textContent =
        formatMoney(current.provisions);

    if (previous) {
        const previousValue = calculateNetWorth(
            previous,
            includeProvisions
        );

        const monthlyChange = currentValue - previousValue;

        const monthlyPercentage = previousValue !== 0
            ? (monthlyChange / Math.abs(previousValue)) * 100
            : null;

        setIndicator(
            "net-worth-monthly-change",
            monthlyChange
        );

        document.getElementById(
            "net-worth-monthly-percent"
        ).textContent = monthlyPercentage !== null
            ? `${monthlyPercentage.toFixed(2)}% respecto al mes anterior`
            : "Sin base para calcular porcentaje";

        updateTrend(monthlyChange);
    } else {
        document.getElementById(
            "net-worth-monthly-change"
        ).textContent = "Sin datos";

        document.getElementById(
            "net-worth-monthly-percent"
        ).textContent = "No existe un registro del mes anterior";

        updateTrend(null);
    }

    const firstRecord = history[0];

    const firstValue = calculateNetWorth(
        firstRecord,
        includeProvisions
    );

    const accumulatedChange = currentValue - firstValue;

    const accumulatedPercentage = firstValue !== 0
        ? (accumulatedChange / Math.abs(firstValue)) * 100
        : null;

    setIndicator(
        "net-worth-accumulated-change",
        accumulatedChange
    );

    document.getElementById(
        "net-worth-accumulated-percent"
    ).textContent = accumulatedPercentage !== null
        ? `${accumulatedPercentage.toFixed(2)}% desde el primer registro`
        : "Sin base para calcular porcentaje";

    const historicalValues = history.map(item => ({
        date: item.date,
        value: calculateNetWorth(item, includeProvisions)
    }));

    const maximumRecord = historicalValues.reduce(
        (maximum, item) =>
            item.value > maximum.value ? item : maximum,
        historicalValues[0]
    );

    document.getElementById(
        "net-worth-maximum"
    ).textContent = formatMoney(maximumRecord.value);

    document.getElementById(
        "net-worth-maximum-date"
    ).textContent = maximumRecord.date.toLocaleDateString(
        "es-MX",
        {
            month: "long",
            year: "numeric"
        }
    );

    drawNetWorthChart(history);
}

// =====================================
// GRÁFICA DE FORTUNA NETA
// =====================================

function drawNetWorthChart(history) {
    const canvas = document.getElementById("net-worth-chart");

    if (!canvas) return;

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
            labels: labels,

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

        financialData.budgets = data.budgets.map(item => ({
            ...item,
            month: String(item.month || "").trim(),
            category: String(item.category || "").trim(),
            budget: parseNumber(item.budget)
        }));

        financialData.movements = data.movements.map(item => ({
            ...item,
            date: parseDate(item.date),
            category: String(item.category || "").trim(),
            description: String(item.description || ""),
            amount: parseNumber(item.amount)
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

if (selectedMonthElement) {
    selectedMonthElement.addEventListener(
        "change",
        updateDashboard
    );
}

if (provisionToggleElement) {
    provisionToggleElement.addEventListener(
        "change",
        updateNetWorth
    );
}

if (loanToggleElement) {
    loanToggleElement.addEventListener(
        "change",
        updateBudgets
    );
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
