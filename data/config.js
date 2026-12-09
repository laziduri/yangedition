// Site settings. Edit these and nothing else needs to change.
window.SITE = {
  name: 'Yang Editions',
  tagline: 'Editions, objects and apparel from the artists who shaped contemporary art.',
  currency: 'SGD',
  // Where orders go. The checkout opens the customer's email app with the order addressed here.
  orderEmail: 'hello@yangeditions.com',
  // Optional: a WhatsApp number in international format (digits only), shown on checkout as a second way to confirm.
  whatsapp: '',
  // Optional: a form endpoint (e.g. Formspree / Getform / your own API) that receives the order as JSON.
  // Leave empty to use email only.
  orderEndpoint: '',
  // Optional: a Stripe Checkout / Payment Link URL. When set, the "Pay now" button appears on checkout.
  paymentLink: '',
  // Payment instructions shown on the order confirmation.
  paymentNote: 'We will confirm stock and send PayNow or bank transfer details by email within one working day. Collection from Yang Gallery, Singapore, or islandwide delivery.',
  address: 'Yang Gallery, Singapore',
  hours: 'Tuesday to Sunday, 11 am to 7 pm',
  phone: '+65 0000 0000',
  instagram: 'yangeditions',
  shippingSG: 12,          // flat delivery charge in Singapore
  freeShippingOver: 300,   // free delivery above this subtotal
  // Best sellers on the home page: product ids, in order. Swap these for the real best sellers once sales come in.
  bestSellers: [72, 29, 93, 1, 88, 44, 82, 101],
  usdToSgd: 1.3,           // rough rate, used only to judge the free-delivery threshold for USD-priced pieces; prices are never converted
};
