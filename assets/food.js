(() => {
  const KEY = "finux-food-records-v1";
  const form = document.getElementById("record-form");
  const list = document.getElementById("list");
  const counts = document.getElementById("counts");
  const status = document.getElementById("status");

  const limits = {
    cold: { unit: "F", test: (n) => n <= 41, label: "at or below 41°F" },
    freezer: { unit: "F", test: (n) => n <= 0, label: "at or below 0°F" },
    hot: { unit: "F", test: (n) => n >= 135, label: "at or above 135°F" },
    poultry: { unit: "F", test: (n) => n >= 165, label: "at or above 165°F" },
    ground: { unit: "F", test: (n) => n >= 155, label: "at or above 155°F" },
    cuts: { unit: "F", test: (n) => n >= 145, label: "at or above 145°F" },
  };

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "[]"); }
    catch { return []; }
  }
  function save(rows) { localStorage.setItem(KEY, JSON.stringify(rows)); }

  function toF(value, unit) {
    const n = Number(String(value).replace(",", "."));
    if (!Number.isFinite(n)) return null;
    const u = String(unit || "").trim().toLowerCase();
    if (u === "c" || u === "°c" || u === "celsius") return (n * 9) / 5 + 32;
    return n;
  }

  function judge(row) {
    if (row.kind !== "Temperature check" || row.check === "none") return { text: "No automatic check", cls: "" };
    const rule = limits[row.check];
    const f = toF(row.value, row.unit);
    if (!rule || f === null) return { text: "Could not read a temperature", cls: "flag" };
    return rule.test(f)
      ? { text: "Within the listed limit (" + rule.label + ")", cls: "ok" }
      : { text: "Outside the listed limit (" + rule.label + ")", cls: "flag" };
  }

  function render() {
    const rows = load();
    const alerts = rows.filter((row) => judge(row).cls === "flag").length;
    counts.textContent = rows.length + (rows.length === 1 ? " record" : " records") + " · " + alerts + (alerts === 1 ? " temperature alert" : " temperature alerts");
    if (!rows.length) {
      list.innerHTML = "<p>No records yet. Save a temperature check to try the flow.</p>";
      return;
    }
    const table = document.createElement("table");
    table.innerHTML = "<thead><tr><th>When</th><th>Type</th><th>Item</th><th>Value</th><th>Check</th><th></th></tr></thead>";
    const body = document.createElement("tbody");
    rows.slice().reverse().forEach((row) => {
      const result = judge(row);
      const tr = document.createElement("tr");
      tr.innerHTML = "<td></td><td></td><td></td><td></td><td></td><td></td>";
      tr.children[0].textContent = row.when;
      tr.children[1].textContent = row.kind;
      tr.children[2].textContent = row.item;
      tr.children[3].textContent = row.value + " " + row.unit;
      tr.children[4].textContent = result.text;
      tr.children[4].className = result.cls;
      const del = document.createElement("button");
      del.type = "button";
      del.className = "ghost";
      del.textContent = "Delete";
      del.addEventListener("click", () => {
        save(load().filter((item) => item.id !== row.id));
        render();
      });
      tr.children[5].appendChild(del);
      body.appendChild(tr);
    });
    table.appendChild(body);
    list.replaceChildren(table);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const rows = load();
    rows.push({
      id: String(Date.now()) + "-" + Math.random().toString(16).slice(2),
      when: new Date().toISOString(),
      kind: data.get("kind"),
      item: String(data.get("item") || "").trim(),
      value: String(data.get("value") || "").trim(),
      unit: String(data.get("unit") || "").trim(),
      check: data.get("check"),
      notes: String(data.get("notes") || "").trim(),
    });
    save(rows);
    form.reset();
    document.getElementById("unit").value = "°F";
    status.textContent = "Saved on this device.";
    render();
  });

  document.getElementById("export").addEventListener("click", () => {
    const rows = load();
    const lines = ["when,kind,item,value,unit,check,result,notes"];
    rows.forEach((row) => {
      const cells = [row.when, row.kind, row.item, row.value, row.unit, row.check, judge(row).text, row.notes]
        .map((cell) => '"' + String(cell).replaceAll('"', '""') + '"');
      lines.push(cells.join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "finux-food-records.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  render();
})();
