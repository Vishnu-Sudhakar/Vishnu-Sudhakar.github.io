// Picks the edition: the night edition (21:00–09:00 local, set in <head>) or the day site.
if (document.documentElement.dataset.mode === 'night') import('./night.js');
else import('./main.js');
