# Yang Editions — website

Static site (plain HTML, CSS, JS). No build step. Open `index.html` through any web server, or upload the whole folder to Netlify, Vercel, GitHub Pages or a normal host.

## Pages
- `index.html` — home: hero, curved artist carousel, featured pieces, gallery strip
- `artists.html` / `artist.html?a=<slug>` — the twelve artists and their bios
- `shop.html` — shop by artist (`?artist=<slug>`, `?cat=<category>`), sort, cart drawer
- `product.html?id=<n>` — product page with size and quantity
- `checkout.html` — delivery or collection, order confirmation, order emailed to the gallery
- `contact.html`

## Editing content
- **Products:** `data/products.js`. One line per item: id, name, category, price in SGD, sizes (`opts`) or a fixed detail (`spec`). Set `artist` to another slug to add a new artist's products; the shop groups by artist on its own and lists artists without products under "Coming soon". Product images go in `assets/img/products/<id>.jpg` (square, white background).
- **Artists:** `data/artists.js`. Photos in `assets/img/artists/<slug>.jpg`.
- **Settings:** `data/config.js` — order email, phone, hours, address, Instagram, delivery charge and free-delivery threshold.

## Orders and payment
Checkout works now without any server: the order is given a number, shown as a receipt, and the customer's email app opens with it addressed to `orderEmail`. To upgrade:
- `orderEndpoint` — a form endpoint (Formspree, Getform, your own API) receives the order as JSON, so it no longer depends on the customer's email app.
- `paymentLink` — a Stripe Payment Link or Checkout URL adds a "Pay now" button.

## Local preview
```bash
python3 -m http.server 8780
```
Then open http://localhost:8780
