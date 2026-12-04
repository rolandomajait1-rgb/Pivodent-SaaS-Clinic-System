export const normalizePlanFeaturesList = (featuresRaw) => {
  if (!featuresRaw) return [];
  let parsed = featuresRaw;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed);
      }
    } catch {
      return parsed
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  if (Array.isArray(parsed)) {
    return parsed.map((item) => String(item).trim()).filter(Boolean);
  }
  if (parsed && typeof parsed === 'object') {
    const items = [];
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'string' && val.trim()) {
        items.push(val.trim());
      } else if (val === true) {
        items.push(key.replace(/_/g, ' '));
      }
    }
    return items;
  }
  return [];
};
