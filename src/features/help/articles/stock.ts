/** Help articles: stock. */
import type { HelpArticle } from '../model';

export const STOCK_ARTICLES: HelpArticle[] = [
  {
    id: 'add-product',
    group: 'stock',
    roles: ['owner'],
    route: '/inventory',
    screens: ['/inventory/form', '/inventory/[id]'],
    related: ['opening-stock', 'deliveries', 'stock-count'],
    text: {
      en: {
        title: 'Add a product or tool',
        short:
          'The owner adds every product and tool in More → Inventory & Tools. Retail products with a selling price can then be sold in Sale.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.inventory]].',
          'Tap [[inventory.add]] at the top.',
          'Type the [[inventory.fields.name]].',
          'Under [[inventory.fields.kind]], choose [[inventory.kinds.consumable]] (used in services), [[inventory.kinds.retail]] (sold to customers) or [[inventory.kinds.tool]].',
          'Under [[inventory.fields.unit]], choose how you count it, for example [[inventory.units.pcs]] or [[inventory.units.ml]].',
          'Fill in [[inventory.fields.reorder]] and [[inventory.fields.packSize]]. For a retail product, also type the [[inventory.fields.price]].',
          'Tap [[common.save]]. The new item opens, with nothing on hand until you add opening stock or receive a delivery.',
        ],
        problems: [
          {
            q: "Why can't I see Add Item?",
            a: 'Only the owner adds and edits items. Everyone else can see the list (the front desk and staff members see it as [[more.rows.stock]]).',
          },
          {
            q: "Why can't I save the item?",
            a: 'Every item needs a name, and a retail product needs a selling price. Each name can be used only once: [[errors.item_exists]]',
          },
          {
            q: 'How do I stop using an item without losing its history?',
            a: 'Open the item, tap [[common.edit]] and switch off [[inventory.fields.active]]. It leaves the lists but keeps its movements.',
          },
        ],
        searchWords: [
          'new product',
          'add stock item',
          'retail product',
          'consumable',
          'add tool',
          'equipment',
          'shampoo',
        ],
      },
    },
  },
  {
    id: 'opening-stock',
    feature: 'stock',
    group: 'stock',
    roles: ['owner'],
    route: '/inventory/opening',
    related: ['add-product', 'stock-count', 'deliveries'],
    text: {
      en: {
        title: 'Count your opening stock',
        short:
          'When you start with Saloqo, enter what is on your shelves now and what each one cost. Do it once, after adding your items.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.inventory]].',
          'Tap [[inventory.opening.title]].',
          'For each item on the shelf, type the [[inventory.opening.qty]] you have now.',
          'Type the [[inventory.opening.cost]]: what you paid for one, in the unit the item is counted in.',
          'Leave items you do not have empty. You can count them later.',
          'Tap [[inventory.opening.save]]. The total value goes into your books as opening stock.',
        ],
        problems: [
          {
            q: 'Can I bring my stock from a file?',
            a: 'Yes: open [[more.rows.bringData]] and tap [[bring.kind.stock]]. Items you already counted here stay as they are.',
          },
          {
            q: "Why can't I save?",
            a: 'Type a quantity above 0 for at least one item, and a cost for every item that has a quantity.',
          },
          {
            q: 'I already saved opening stock. How do I fix a number?',
            a: 'Each item is counted once per branch. A counted item shows [[inventory.opening.done]], and saving it again is refused. To correct a number, use [[inventory.count]].',
          },
          {
            q: "Why can't I see Opening Stock?",
            a: 'Only the owner enters opening stock.',
          },
        ],
        searchWords: [
          'starting stock',
          'initial stock',
          'stock on hand',
          'first count',
          'set up stock',
          'shelf count',
        ],
      },
    },
  },
  {
    id: 'stock-count',
    feature: 'stock',
    group: 'stock',
    roles: ['owner', 'manager'],
    route: '/inventory/count',
    screens: ['/inventory'],
    related: ['add-product', 'deliveries', 'reports'],
    text: {
      en: {
        title: 'Count stock and fix differences',
        short:
          'Count what is on the shelf and type it in. Saloqo sets the stock to your count and shows how much the value changed.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.inventory]].',
          'Tap [[inventory.count]].',
          'For each item you counted, type what is on the shelf. Under each item you see what the books say and the difference.',
          'Leave items you did not count empty: they are skipped.',
          'Add a [[inventory.countNote]] if you want, for example who counted.',
          'Tap [[inventory.countSave]].',
        ],
        problems: [
          {
            q: "Why can't I see Stock Count?",
            a: 'Only the owner and managers count stock.',
          },
          {
            q: 'How do I take out one broken or expired item?',
            a: 'The owner opens the item, taps [[inventory.adjust]], chooses [[inventory.adjustOut]] and types the reason. Every change needs a reason.',
          },
          {
            q: 'Why is an item below zero?',
            a: 'More was sold or used than the books had, often because a delivery was not entered. Count it to set the real number.',
          },
        ],
        searchWords: [
          'stocktake',
          'inventory count',
          'stock difference',
          'missing stock',
          'wrong stock',
          'stock check',
        ],
      },
    },
  },
  {
    id: 'deliveries',
    feature: 'stock',
    group: 'stock',
    roles: ['owner', 'manager', 'cashier', 'accountant'],
    route: '/deliveries/new',
    screens: ['/deliveries', '/deliveries/[id]'],
    related: ['suppliers-bills', 'add-product', 'stock-count'],
    text: {
      en: {
        title: 'Receive a delivery',
        short:
          'Whoever is at the door records what arrived, without prices. Then the owner, a manager or the accountant adds the prices from the invoice: that makes the supplier bill and puts the items in stock.',
        steps: [
          'Open [[tabs.more]], tap [[more.rows.inventory]] (the front desk sees [[more.rows.stock]]), then tap [[deliveries.receive]].',
          'Under [[deliveries.from]], choose the supplier, or tap [[deliveries.otherSupplier]] and type their name.',
          'Under [[deliveries.items]], tap each item that came. Type the [[purchases.qtyPacks]] and check [[purchases.packHolds]].',
          'Add the [[deliveries.notePhoto]] and tap [[deliveries.save]]. Nothing goes into stock yet.',
          'To add the prices (owner, manager or accountant): open [[deliveries.title]] and tap the delivery under [[deliveries.status.waiting]].',
          'Under [[deliveries.addPrices]], type the [[purchases.unitPrice]] of one pack for each item, from the invoice.',
          'Tap [[deliveries.savePrices]]. The bill is saved unpaid, and the stock goes up.',
        ],
        problems: [
          {
            q: "Why can't I save the delivery?",
            a: 'Each item needs how many packs came and what one pack holds. The front desk must also add a photo of the delivery note or invoice.',
          },
          {
            q: "Why didn't the stock go up?",
            a: 'A delivery goes into stock only once it is priced. Until then it shows as [[deliveries.status.waiting]].',
          },
          {
            q: 'A delivery was entered by mistake. What do I do?',
            a: 'Open it and tap [[deliveries.cancel]], with a reason. While it waits for prices, the person who received it, the owner, a manager or the accountant can cancel it.',
          },
        ],
        searchWords: [
          'goods received',
          'stock arrived',
          'supplier delivery',
          'delivery note',
          'receive stock',
          'order arrived',
        ],
      },
    },
  },
  {
    id: 'product-list',
    group: 'stock',
    roles: ['owner'],
    route: '/inventory',
    related: ['quick-sale', 'starter-includes'],
    text: {
      en: {
        title: 'Add products with a name and price',
        short:
          'On Starter you keep a simple list of products to sell. Add a name and a price, then sell it in Quick Sale. Stock is not counted.',
        steps: [
          'Open [[tabs.more]] and tap [[sale.products]].',
          'Tap [[common.add]].',
          'Type the name and the selling price, then tap [[common.save]].',
          'In [[tabs.sale]], tap the product to add it to the bill.',
        ],
        problems: [
          {
            q: 'Where do I count stock?',
            a: 'Counting stock, deliveries and supplier bills are part of Advanced and Team.',
          },
          {
            q: 'I moved from Advanced. Are my products still there?',
            a: 'Yes. They stay in the list and you can sell them. The stock numbers are kept for when you move back. Supplies and tools from before are listed below them, to read only.',
          },
        ],
        searchWords: ['shampoo', 'retail', 'sell product', 'add item', 'product price', 'simple products'],
      },
    },
  },
];
