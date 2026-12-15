const status = document.getElementById('status');
const number = new Intl.NumberFormat('en');
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', timeStyle: 'medium' });
let lastUpdate;

async function refresh() {
    try {
        const response = await fetch('/api/stats', { signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error(response.status);
        const stats = await response.json();
        for (const key of ['active', 'today', 'month']) {
            document.getElementById(key).textContent = number.format(stats[key]);
        }
        lastUpdate = clock.format(new Date(stats.updatedAt));
        status.textContent = `Updated at ${lastUpdate} · Paris time`;
    } catch {
        status.textContent = lastUpdate
            ? `Connection interrupted · Last updated at ${lastUpdate}, Paris time`
            : 'Statistics are temporarily unavailable.';
    } finally {
        setTimeout(refresh, 10_000);
    }
}

refresh();
