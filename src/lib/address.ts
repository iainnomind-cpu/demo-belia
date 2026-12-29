/** What the customer fills in at checkout */
export interface AddressForm {
  name: string;
  phone: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  zip: string;
  reference: string;
}

export interface StreetParts {
  street: string;
  number: string;
  neighborhood: string;
  reference?: string;
}

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

/**
 * Street, number, neighborhood and reference travel together in one line:
 * "Hidalgo No. 123, Col. Centro (Referencia: portón negro)".
 * An order can be created by the browser or by the Stripe webhook, which only has the address
 * saved on the payment. In one line, both save the same thing and the order emails show it whole.
 */
export const joinStreet = (a: StreetParts): string => {
  const number = clean(a.number).replace(/^(#|(no|n[uú]m)\.)\s*/i, '');
  const neighborhood = clean(a.neighborhood).replace(/^col(onia)?(\.\s*|\s+)/i, '');
  const reference = clean(a.reference ?? '');
  return `${clean(a.street)} No. ${number}, Col. ${neighborhood}${reference && ` (Referencia: ${reference})`}`;
};

/** Undoes joinStreet. Null for older orders, where the customer wrote the line freely. */
export const splitStreet = (line = ''): StreetParts | null => {
  const m = /^(.+?) No\. (.+?), Col\. (.+?)(?: \(Referencia: (.+)\))?$/.exec(line);
  return m && { street: m[1], number: m[2], neighborhood: m[3], reference: m[4] };
};
