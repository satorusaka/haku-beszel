var __module = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/module.ts
  var module_exports = {};
  __export(module_exports, {
    catalog: () => catalog,
    history: () => history,
    identify: () => identify,
    refresh: () => refresh
  });

  // node_modules/haku-sdk/lib/chunk-M73TU4LD.js
  var sandboxUnavailableModules = [
    "assert",
    "async_hooks",
    "buffer",
    "child_process",
    "cluster",
    "crypto",
    "dgram",
    "diagnostics_channel",
    "dns",
    "domain",
    "events",
    "fs",
    "fs/promises",
    "http",
    "http2",
    "https",
    "inspector",
    "module",
    "net",
    "os",
    "path",
    "perf_hooks",
    "process",
    "querystring",
    "readline",
    "repl",
    "stream",
    "string_decoder",
    "sys",
    "timers",
    "tls",
    "trace_events",
    "tty",
    "url",
    "util",
    "v8",
    "vm",
    "wasi",
    "worker_threads",
    "zlib"
  ];
  var builtins = new RegExp(`^(node:.*|${sandboxUnavailableModules.map((name) => name.replace("/", "\\/")).join("|")})(\\/.*)?$`);
  function defineRuntimeModule(module) {
    return module;
  }

  // node_modules/haku-sdk/lib/extension.js
  function defineCapability(definition) {
    return definition;
  }

  // src/capabilities.ts
  var reading = { type: "number", nullable: true };
  var count = { type: "number" };
  var words = (maxLength) => ({ type: "string", maxLength });
  var status = { type: "string", maxLength: 8, enum: ["up", "down", "paused", "pending"] };
  var rows = 32;
  var hours = 24;
  var usage = { name: words(64), status, cpu: reading, memory: reading, disk: reading, temperature: reading };
  var required = Object.keys(usage);
  var servers = defineCapability({
    name: "satorusaka.beszel.servers.v1",
    report: {
      type: "object",
      required: ["up", "down", "total", "headline", "detail", "servers"],
      properties: {
        up: count,
        down: count,
        total: count,
        // The 2×1's two lines.
        headline: words(64),
        detail: words(64),
        servers: { type: "array", maxItems: rows, items: { type: "object", required, properties: usage } }
      }
    },
    actions: {}
  });
  var server = defineCapability({
    name: "satorusaka.beszel.server.v1",
    report: {
      type: "object",
      required: [...required, "uptime", "uptimeUnit", "since", "day"],
      properties: {
        ...usage,
        uptime: reading,
        uptimeUnit: { ...words(8), nullable: true },
        // When it went down, or null while it is up.
        since: { ...words(32), nullable: true },
        // CPU over the last 24 hours, oldest first.
        day: { type: "array", maxItems: hours, items: { type: "object", required: ["cpu"], properties: { cpu: reading } } }
      }
    },
    actions: {}
  });
  var containers = defineCapability({
    name: "satorusaka.beszel.containers.v1",
    report: {
      type: "object",
      required: ["server", "status", "running", "unhealthy", "containers"],
      properties: {
        server: words(64),
        status,
        running: count,
        unhealthy: count,
        containers: {
          type: "array",
          maxItems: rows,
          items: { type: "object", required: ["name", "cpu", "memory", "unhealthy"], properties: { name: words(64), cpu: reading, memory: reading, unhealthy: { type: "boolean" } } }
        }
      }
    },
    actions: {}
  });

  // src/module.ts
  var allServers = "servers";
  var minute = 6e4;
  var hour = 60 * minute;
  var dayAge = 10 * minute;
  var together = 4;
  var unhealthy = 3;
  var parts = {
    cpu: { label: "CPU", icon: "memory", unit: "%", now: (info) => info.cpu, then: (stats) => stats.cpu, field: "stats.cpu" },
    memory: { label: "Memory", icon: "memory_alt", unit: "%", now: (info) => info.mp, then: (stats) => stats.mp, field: "stats.mp" },
    disk: { label: "Disk", icon: "hard_drive", unit: "%", now: (info) => info.dp, then: (stats) => stats.dp, field: "stats.dp" },
    // Beszel shows a server's hottest sensor, so its history is the hottest one too.
    temperature: {
      label: "Temperature",
      icon: "device_thermostat",
      unit: "\xB0C",
      now: (info) => info.dt || void 0,
      then: (stats) => stats.t && Object.keys(stats.t).length ? Math.max(...Object.values(stats.t)) : void 0,
      field: "stats.t"
    }
  };
  var averages = {
    "6h": { type: "10m", step: 10 * minute },
    "24h": { type: "20m", step: 20 * minute },
    "7d": { type: "120m", step: 120 * minute }
  };
  var listed;
  var days = /* @__PURE__ */ new Map();
  var server2 = (ctx) => ctx.settings.address.includes("://") ? ctx.settings.address : `http://${ctx.settings.address}`;
  var instant = (time) => new Date(time.replace(" ", "T")).toISOString();
  var beszelTime = (at) => new Date(at).toISOString().replace("T", " ");
  var nameOf = (name) => name.trim().slice(0, 64) || "Server";
  async function list(ctx, collection, query) {
    const url = new URL(`/api/collections/${collection}/records`, server2(ctx));
    url.search = new URLSearchParams({ skipTotal: "1", ...query }).toString();
    const response = await ctx.fetch(url, { headers: { Authorization: ctx.secret("apiKey") } });
    if (response.status === 401) throw ctx.keyRejected("Beszel doesn\u2019t know this key.");
    const location = response.headers.location;
    if (response.status >= 300 && response.status < 400 && location) {
      throw new Error(`This address forwards to another. Use ${new URL(location, server2(ctx)).origin} instead.`);
    }
    const answer = response.ok ? await response.json().catch(() => void 0) : void 0;
    if (answer?.items) return answer.items;
    if (response.ok || response.status === 404) throw new Error("There\u2019s no Beszel hub at this address.");
    throw new Error(`Beszel answered ${response.status}.`);
  }
  var readSystems = (ctx) => list(ctx, "systems", { perPage: "200", sort: "name", fields: "id,name,status,info,updated" });
  var readContainers = (ctx) => list(ctx, "containers", { perPage: "1000", sort: "name", fields: "system,name,status,health,cpu,memory" });
  var readStats = (ctx, system, type, since, field) => list(ctx, "system_stats", { perPage: "288", sort: "created", fields: `created,${field}`, filter: `system='${system}' && type='${type}' && created>='${since}'` });
  var signature = (systems) => JSON.stringify(systems.map(({ id, name, info }) => [id, name, Boolean(info?.dt)]));
  var has = (system, part) => part !== "temperature" || Boolean(system.info?.dt);
  var usage2 = (system) => {
    const read = (part) => system.status === "up" && system.info ? parts[part].now(system.info) ?? null : null;
    return { name: nameOf(system.name), status: system.status, cpu: read("cpu"), memory: read("memory"), disk: read("disk"), temperature: read("temperature") };
  };
  var place = { down: 0, up: 1, pending: 1, paused: 2 };
  function serversReport(systems) {
    const of = (status2) => systems.filter((system) => system.status === status2);
    const [up, down, paused] = [of("up"), of("down"), of("paused")];
    const total = systems.length;
    const noun = total === 1 ? "server" : "servers";
    const [headline, detail] = !total ? ["No servers", "None shared with Haku"] : down.length === 1 ? [nameOf(down[0].name), "Down"] : down.length ? [`${down.length} down`, down.map(({ name }) => name).join(", ")] : up.length === total ? ["All up", `${total} ${noun}`] : [`${up.length} up`, paused.length ? `${paused.length} paused` : `${total} ${noun}`];
    return {
      up: up.length,
      down: down.length,
      total,
      headline,
      detail: detail.slice(0, 64),
      servers: systems.toSorted((a, b) => place[a.status] - place[b.status]).slice(0, rows).map(usage2)
    };
  }
  function uptime(seconds) {
    if (!seconds) return [null, null];
    const [value, unit] = seconds >= 86400 ? [seconds / 86400, "day"] : seconds >= 3600 ? [seconds / 3600, "hour"] : [seconds / 60, "min"];
    const whole = Math.floor(value);
    return [whole, whole === 1 || unit === "min" ? unit : `${unit}s`];
  }
  async function cpuDay(ctx, id) {
    const now = ctx.now();
    const kept = days.get(id);
    if (kept && now - kept.at < dayAge) return kept.day;
    const start = now - hours * hour;
    const sums = Array.from({ length: hours }, () => ({ sum: 0, count: 0 }));
    for (const { created, stats } of await readStats(ctx, id, averages["24h"].type, beszelTime(start), parts.cpu.field)) {
      const slot = sums[Math.min(hours - 1, Math.floor((Date.parse(instant(created)) - start) / hour))];
      if (slot && typeof stats.cpu === "number") {
        slot.sum += stats.cpu;
        slot.count++;
      }
    }
    const day = sums.map(({ sum, count: count2 }) => ({ cpu: count2 ? Math.round(sum / count2 * 10) / 10 : null }));
    days.set(id, { at: now, day });
    return day;
  }
  async function serverReport(ctx, system) {
    const up = system.status === "up";
    const [value, unit] = uptime(up ? system.info?.u : void 0);
    return { ...usage2(system), uptime: value, uptimeUnit: unit, since: system.status === "down" ? instant(system.updated) : null, day: up ? await cpuDay(ctx, system.id) : [] };
  }
  function containersReport(system, all) {
    const running = system.status === "up" ? all.filter(({ system: id, status: status2 }) => id === system.id && (!status2 || status2.startsWith("Up"))) : [];
    const failing = (container) => container.health === unhealthy;
    return {
      server: nameOf(system.name),
      status: system.status,
      running: running.length,
      unhealthy: running.filter(failing).length,
      containers: running.toSorted((a, b) => Number(failing(b)) - Number(failing(a)) || b.memory - a.memory).slice(0, rows).map((container) => ({ name: container.name.slice(0, 64), cpu: container.cpu, memory: Math.round(container.memory), unhealthy: failing(container) }))
    };
  }
  var split = (key) => key.split("#");
  var { identify, catalog, refresh, history } = defineRuntimeModule({
    async identify(ctx) {
      const { firstRun } = await (await ctx.fetch(new URL("/api/beszel/first-run", server2(ctx)))).json();
      return typeof firstRun === "boolean" ? "Beszel" : null;
    },
    async catalog(ctx) {
      const systems = await readSystems(ctx);
      listed = signature(systems);
      return [
        { key: allServers, label: "All servers", icon: "dns", order: 0, capabilities: [servers.name] },
        ...systems.flatMap((system, index) => [
          { key: system.id, label: nameOf(system.name), icon: "dns", order: index + 1, capabilities: [server.name, containers.name] },
          ...Object.keys(parts).filter((part) => has(system, part)).map((part) => ({
            key: `${system.id}#${part}`,
            label: `${nameOf(system.name)} \xB7 ${parts[part].label}`,
            icon: parts[part].icon,
            order: index + 1,
            capabilities: ["sensor.number.v1"],
            partOf: system.id,
            ...part === "temperature" ? { deviceClass: "temperature" } : {}
          }))
        ])
      ];
    },
    async refresh(ctx, keys) {
      const systems = await readSystems(ctx);
      if (listed !== void 0 && listed !== signature(systems)) await ctx.resources.reload();
      const byId = new Map(systems.map((system) => [system.id, system]));
      for (const id of days.keys()) if (!byId.has(id)) days.delete(id);
      const whole = keys.filter((key) => byId.has(key));
      const boxes = whole.length ? await readContainers(ctx) : [];
      const reports = [];
      for (let from = 0; from < whole.length; from += together) {
        reports.push(...(await Promise.all(whole.slice(from, from + together).map(async (key) => {
          const system = byId.get(key);
          return [
            { key, capability: server.name, value: await serverReport(ctx, system) },
            { key, capability: containers.name, value: containersReport(system, boxes) }
          ];
        }))).flat());
      }
      for (const key of keys) {
        if (byId.has(key)) continue;
        const [id, part] = split(key);
        if (key === allServers) reports.push({ key, capability: servers.name, value: serversReport(systems) });
        else if (part) {
          const system = byId.get(id);
          const value = system && usage2(system)[part];
          reports.push({ key, capability: "sensor.number.v1", value: typeof value === "number" ? { value, unit: parts[part].unit, digits: part === "temperature" ? 0 : 1 } : null });
        } else reports.push(...[server, containers].map(({ name }) => ({ key, capability: name, value: null })));
      }
      return reports;
    },
    async history(ctx, { key, window, windowName, maxItems }) {
      const [id, name] = split(key);
      const average = averages[windowName];
      if (!name || !average) return null;
      const { type, step } = average;
      const part = parts[name];
      const [start, end] = [Date.parse(window.start), Date.parse(window.end)];
      const samples = (await readStats(ctx, id, type, beszelTime(start), part.field)).map(({ created, stats }) => ({ at: instant(created), value: part.then(stats) ?? null })).filter(({ at }) => Date.parse(at) < end).slice(-maxItems);
      if (!samples.length) return null;
      const spans = [];
      for (const { at, value } of samples) {
        if (value === null) continue;
        const time = Date.parse(at);
        const last = spans.at(-1);
        if (last && time - last.end <= step * 1.5) last.end = time;
        else spans.push({ start: Math.max(start, time - step), end: time });
      }
      const newest = spans.at(-1);
      if (newest && end - newest.end <= step * 1.5) newest.end = end;
      const coverage = spans.filter((span) => span.end > span.start).slice(-48).map((span) => ({ start: new Date(span.start).toISOString(), end: new Date(span.end).toISOString() }));
      return { unit: part.unit, samples, coverage };
    }
  });
  return __toCommonJS(module_exports);
})();
