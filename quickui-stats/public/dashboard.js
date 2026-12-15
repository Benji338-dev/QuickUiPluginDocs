const status = document.getElementById('status');
const number = new Intl.NumberFormat('fr-FR');
const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', timeStyle: 'medium' });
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
        status.textContent = `Actualisé à ${lastUpdate} · heure de Paris`;
    } catch {
        status.textContent = lastUpdate
            ? `Connexion interrompue · dernière mise à jour à ${lastUpdate}, heure de Paris`
            : 'Statistiques momentanément indisponibles.';
    } finally {
        setTimeout(refresh, 10_000);
    }
}

refresh();
