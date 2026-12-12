/**
 * Build Marketplace title + description from a product.
 * Title is English (searchable), description mixes Bengali + English keywords.
 */

export function buildCaption(product, config) {
  const mp = config.marketplace;
  const cat = config.categories.find((c) => c.key === product.categoryKey);

  const title = truncateAtWord(product.name, config.maxTitleLength);

  const source = product.description
    ? truncateAtWord(product.description, config.maxDescriptionSourceLength)
    : "";

  const lines = [
    `🔋 ${product.name}`,
    ``,
    `✅ অরিজিনাল ও টেস্টেড পণ্য — LithiumKing BD`,
    cat ? `✅ ক্যাটাগরি: ${cat.label}` : null,
    `✅ ওয়ারেন্টি ও টেকনিক্যাল সাপোর্ট`,
    source ? `` : null,
    source ? `📋 ${source}` : null,
    ``,
    `📍 ঘোড়াঘাট, দিনাজপুর · সারাদেশে ডেলিভারি`,
    `📞 অর্ডার / পরামর্শ: ${mp.contact} (কল বা WhatsApp)`,
    `🌐 বিস্তারিত: ${product.permalink}`
  ].filter((l) => l !== null);

  return { title, description: lines.join("\n") };
}

export function truncateAtWord(str, max) {
  const s = String(str).trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut).trim() + "…";
}
