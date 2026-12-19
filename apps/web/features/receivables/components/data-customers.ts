import { ORDERS } from "@/features/dashboard/components/data"

import { type Contact, type Customer, type CustomerId } from "./data-types"
import { portrait } from "./data-people"

/** A Dashboard customer as a billing contact here, under the queue's own name
 *  and portrait, so the two pages show one person. Its invoices bill in USD,
 *  so its buyers work for the USD customers. */
const buyer = (name: string, email: string, phone: string): Contact => ({
  name,
  email,
  phone,
  avatar: ORDERS.find((order) => order.customer === name)?.image,
})

export const CUSTOMERS: Record<CustomerId, Customer> = {
  kite: {
    name: "Kite Fitness",
    kind: "Gym chain",
    currency: "USD",
    ownerId: "mira",
    contact: buyer("Owen Brooks", "owen@kitefitness.com", "+1 (312) 555-0142"),
    others: [buyer("Hana Sato", "hana@kitefitness.com", "+1 (312) 555-0187")],
    history: [
      { month: "Dec", days: 3 },
      { month: "Jan", days: 8 },
      { month: "Feb", days: 14 },
      { month: "Mar", days: 22 },
      { month: "Apr", days: 30 },
      { month: "May", days: 41 },
    ],
  },
  atlas: {
    name: "Atlas Freight GmbH",
    kind: "Freight forwarder",
    currency: "EUR",
    ownerId: "mira",
    contact: {
      name: "Kai Brennan",
      email: "k.brennan@atlas-freight.de",
      phone: "+49 40 3861 2290",
      avatar: portrait("1519345182560-3f2917c472ef"),
    },
    others: [
      {
        name: "Taylor Reed",
        email: "t.reed@atlas-freight.de",
        phone: "+49 40 3861 2314",
        avatar: portrait("1506277886164-e25aa3f4ef7f"),
      },
    ],
    history: [
      { month: "Jan", days: 10 },
      { month: "Feb", days: 12 },
      { month: "Mar", days: 9 },
      { month: "Apr", days: 15 },
      { month: "May", days: 20 },
      { month: "Jun", days: 18 },
    ],
  },
  greenleaf: {
    name: "Greenleaf Market",
    kind: "Grocery stores",
    currency: "USD",
    ownerId: "anika",
    contact: buyer(
      "Marcus Reed",
      "marcus@greenleafmarket.com",
      "+1 (503) 555-0126"
    ),
    others: [
      buyer("Ava Morgan", "ava@greenleafmarket.com", "+1 (503) 555-0173"),
      buyer("Elena Ruiz", "elena@greenleafmarket.com", "+1 (503) 555-0158"),
    ],
    history: [
      { month: "Jan", days: 2 },
      { month: "Feb", days: 5 },
      { month: "Mar", days: 4 },
      { month: "Apr", days: 8 },
      { month: "May", days: 6 },
      { month: "Jun", days: 10 },
      { month: "Jul", days: 12 },
    ],
  },
  copperline: {
    name: "Copperline Electric",
    kind: "Electrical contractor",
    currency: "USD",
    ownerId: "anika",
    contact: buyer("Jonah Price", "jonah@copperline.co", "+1 (602) 555-0119"),
    others: [
      buyer("Sana Qureshi", "sana@copperline.co", "+1 (602) 555-0158"),
      buyer("Felix Moreau", "felix@copperline.co", "+1 (602) 555-0171"),
    ],
    history: [
      { month: "Feb", days: 0 },
      { month: "Mar", days: 3 },
      { month: "Apr", days: 1 },
      { month: "May", days: 5 },
      { month: "Jun", days: 2 },
      { month: "Jul", days: 7 },
    ],
  },
  northwind: {
    name: "Northwind Studio",
    kind: "Design studio",
    currency: "USD",
    ownerId: "anika",
    contact: buyer("Clara Diaz", "clara@northwind.studio", "+1 (206) 555-0134"),
    others: [
      {
        name: "Dana Wolfe",
        email: "dana@northwind.studio",
        phone: "+1 (206) 555-0161",
        avatar: portrait("1573496359142-b8d87734a5a2"),
      },
      {
        name: "Remy Laurent",
        email: "remy@northwind.studio",
        phone: "+1 (206) 555-0195",
        avatar: portrait("1542909168-82c3e7fdca5c"),
      },
    ],
    history: [
      { month: "Mar", days: 0 },
      { month: "Apr", days: -2 },
      { month: "May", days: 1 },
      { month: "Jun", days: 3 },
      { month: "Jul", days: 2 },
      { month: "Aug", days: 6 },
    ],
  },
  lumen: {
    name: "Lumen Labs",
    kind: "Biotech startup",
    currency: "USD",
    ownerId: "tomas",
    contact: buyer("Freya Lund", "freya@lumenlabs.io", "+1 (617) 555-0148"),
    others: [
      buyer("Nora Vale", "nora@lumenlabs.io", "+1 (617) 555-0176"),
      buyer("Noah Fischer", "noah@lumenlabs.io", "+1 (617) 555-0139"),
    ],
    history: [
      { month: "Feb", days: 0 },
      { month: "Mar", days: 0 },
      { month: "Apr", days: -1 },
      { month: "May", days: 2 },
      { month: "Jun", days: 0 },
      { month: "Jul", days: 1 },
      { month: "Aug", days: 3 },
    ],
  },
  orbit: {
    name: "Orbit Media",
    kind: "Video agency",
    currency: "USD",
    ownerId: "tomas",
    contact: buyer("Theo Park", "theo@orbitmedia.tv", "+1 (323) 555-0112"),
    others: [
      buyer("Victor Hale", "victor@orbitmedia.tv", "+1 (323) 555-0169"),
      buyer("Mia Laurent", "mia@orbitmedia.tv", "+1 (323) 555-0184"),
    ],
    history: [
      { month: "Mar", days: 1 },
      { month: "Apr", days: 0 },
      { month: "May", days: 2 },
      { month: "Jun", days: 4 },
      { month: "Jul", days: 3 },
      { month: "Aug", days: 5 },
      { month: "Sep", days: 6 },
    ],
  },
  harbor: {
    name: "Harbor Coffee",
    kind: "Coffee roaster",
    currency: "USD",
    ownerId: "tomas",
    contact: buyer("Isla Bennett", "isla@harbor.coffee", "+1 (207) 555-0131"),
    others: [
      buyer("Omar Haddad", "omar@harbor.coffee", "+1 (207) 555-0184"),
      buyer("Ethan Cole", "ethan@harbor.coffee", "+1 (207) 555-0122"),
    ],
    history: [
      { month: "Mar", days: 0 },
      { month: "Apr", days: -1 },
      { month: "May", days: 0 },
      { month: "Jun", days: 1 },
      { month: "Jul", days: 0 },
      { month: "Aug", days: 2 },
      { month: "Sep", days: 1 },
    ],
  },
  summit: {
    name: "Summit Outdoor",
    kind: "Outdoor gear brand",
    currency: "USD",
    ownerId: "tomas",
    contact: buyer(
      "Alex Johnson",
      "alex@summitoutdoor.com",
      "+1 (303) 555-0127"
    ),
    others: [
      buyer("Priya Nair", "priya@summitoutdoor.com", "+1 (303) 555-0152"),
      buyer("Zara Mensah", "zara@summitoutdoor.com", "+1 (303) 555-0166"),
    ],
    history: [
      { month: "Mar", days: -3 },
      { month: "Apr", days: -2 },
      { month: "May", days: -4 },
      { month: "Jun", days: -1 },
      { month: "Jul", days: -3 },
      { month: "Aug", days: -2 },
      { month: "Sep", days: -5 },
    ],
  },
  pinecrest: {
    name: "Pinecrest Hotels",
    kind: "Boutique hotels",
    currency: "CAD",
    ownerId: "mira",
    contact: {
      name: "Harper Lane",
      email: "harper@pinecresthotels.ca",
      phone: "+1 (604) 555-0139",
      avatar: portrait("1607990281513-2c110a25bd8c"),
    },
    others: [
      {
        name: "Finley Ross",
        email: "finley@pinecresthotels.ca",
        phone: "+1 (604) 555-0171",
        avatar: portrait("1487412720507-e7ab37603c6f"),
      },
    ],
    history: [
      { month: "Mar", days: 2 },
      { month: "Apr", days: 1 },
      { month: "May", days: 3 },
      { month: "Jun", days: 0 },
      { month: "Jul", days: 2 },
      { month: "Aug", days: 4 },
      { month: "Sep", days: 2 },
    ],
  },
  mosaic: {
    name: "Mosaic Interiors Ltd",
    kind: "Interior design",
    currency: "GBP",
    ownerId: "mira",
    contact: {
      name: "Jules Martin",
      email: "jules@mosaicinteriors.co.uk",
      phone: "+44 20 7946 0318",
      avatar: portrait("1620075225255-8c2051b6c015"),
    },
    others: [
      {
        name: "Emerson Lee",
        email: "emerson@mosaicinteriors.co.uk",
        phone: "+44 20 7946 0752",
        avatar: portrait("1594744803329-e58b31de8bf5"),
      },
    ],
    history: [
      { month: "Feb", days: -1 },
      { month: "Mar", days: 0 },
      { month: "Apr", days: -2 },
      { month: "May", days: -1 },
      { month: "Jun", days: 0 },
      { month: "Jul", days: -3 },
      { month: "Aug", days: -2 },
    ],
  },
  brightline: {
    name: "Brightline Dental",
    kind: "Dental clinics",
    currency: "USD",
    ownerId: "anika",
    contact: buyer(
      "Lucas Silva",
      "lucas@brightlinedental.com",
      "+1 (512) 555-0145"
    ),
    others: [
      buyer("Leo Grant", "leo@brightlinedental.com", "+1 (512) 555-0163"),
      buyer("Ruby Hall", "ruby@brightlinedental.com", "+1 (512) 555-0118"),
    ],
    history: [
      { month: "Mar", days: -5 },
      { month: "Apr", days: -4 },
      { month: "May", days: -6 },
      { month: "Jun", days: -3 },
      { month: "Jul", days: -5 },
      { month: "Aug", days: -4 },
      { month: "Sep", days: -6 },
    ],
  },
  driftwood: {
    name: "Driftwood Cafe",
    kind: "Cafe",
    currency: "USD",
    ownerId: "tomas",
    contact: {
      name: "Riley Shaw",
      email: "riley@driftwoodcafe.com",
      phone: "+1 (831) 555-0129",
      avatar: portrait("1507591064344-4c6ce005b128"),
    },
    others: [
      {
        name: "Charlie Webb",
        email: "charlie@driftwoodcafe.com",
        phone: "+1 (831) 555-0190",
        avatar: portrait("1531746020798-e6953c6e8e04"),
      },
    ],
    history: [
      { month: "Dec", days: 5 },
      { month: "Jan", days: 12 },
      { month: "Feb", days: 20 },
      { month: "Mar", days: 34 },
      { month: "Apr", days: 58 },
    ],
  },
}
