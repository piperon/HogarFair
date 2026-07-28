// ============================================================================
// Categorización automática de ítems de compra por palabras clave.
// Categorías: 'limpieza' | 'despensa' | 'frescos' | 'otros'
// ============================================================================

const KEYWORDS = {
  limpieza: [
    'detergente', 'jabon', 'jabón', 'cloro', 'lavandina', 'lejia', 'lejía',
    'desinfectante', 'esponja', 'estropajo', 'trapo', 'escoba', 'trapeador',
    'suavizante', 'lavavajilla', 'lavaloza', 'limpiavidrios', 'limpiador',
    'papel higienico', 'papel higiénico', 'servilleta', 'toalla de papel',
    'bolsa de basura', 'bolsas basura', 'guantes', 'ambientador', 'desengrasante',
    'shampoo', 'champú', 'pasta dental', 'pasta de dientes', 'cepillo',
    'desodorante', 'algodon', 'algodón', 'panuelo', 'pañuelo',
  ],
  frescos: [
    'leche', 'huevo', 'huevos', 'queso', 'yogur', 'yogurt', 'mantequilla',
    'carne', 'pollo', 'pescado', 'jamon', 'jamón', 'salchicha', 'tocino',
    'lechuga', 'tomate', 'cebolla', 'papa', 'patata', 'zanahoria', 'manzana',
    'banana', 'platano', 'plátano', 'naranja', 'fresa', 'frutilla', 'uva',
    'aguacate', 'palta', 'brocoli', 'brócoli', 'espinaca', 'fruta', 'verdura',
    'pan', 'crema', 'nata', 'pimiento', 'ajo', 'limon', 'limón', 'pepino',
  ],
  despensa: [
    'arroz', 'pasta', 'fideos', 'harina', 'azucar', 'azúcar', 'sal', 'aceite',
    'vinagre', 'atun', 'atún', 'lenteja', 'frijol', 'poroto', 'garbanzo',
    'cafe', 'café', 'te', 'té', 'galleta', 'cereal', 'avena', 'mermelada',
    'salsa', 'ketchup', 'mayonesa', 'mostaza', 'conserva', 'lata', 'enlatado',
    'agua', 'jugo', 'refresco', 'gaseosa', 'vino', 'cerveza', 'snack', 'chocolate',
    'especias', 'condimento', 'caldo', 'sopa', 'miel',
  ],
};

/**
 * Normaliza (minúsculas, sin acentos) para comparar.
 */
function normalize(str) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Devuelve la categoría deducida de un nombre de producto.
 * @param {string} name
 * @returns {'limpieza'|'despensa'|'frescos'|'otros'}
 */
export function categorize(name) {
  const n = normalize(name);
  for (const [category, words] of Object.entries(KEYWORDS)) {
    for (const w of words) {
      if (n.includes(normalize(w))) return category;
    }
  }
  return 'otros';
}
