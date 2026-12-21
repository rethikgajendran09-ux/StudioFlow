function escapeRegex(input) {
  return String(input || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchRegex(search) {
  const trimmed = String(search || '').trim();
  if (!trimmed) return null;
  return new RegExp(escapeRegex(trimmed), 'i');
}

module.exports = {
  escapeRegex,
  buildSearchRegex,
};

