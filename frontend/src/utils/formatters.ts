const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

export const formatCurrency = (value: number | string | undefined) => {
  return eur.format(Number(value || 0));
};

export const formatDate = (dateString: string | undefined) => {
  return new Date(dateString ?? '').toLocaleDateString("fr-FR");
};

export const formatAsPhoneNumber = (text: string) => {
  text = text.replaceAll(' ', '')
  if (text.length < 4) return text
  if (text[0] === "+") {
    const digits = text.slice(1).replace(/\D/g, '')
    // French numbers keep the familiar "+33 X XX XX .." grouping
    if (digits.startsWith('33')) return ('+33 ' + digits[2] + ' ' + digits.slice(3).replace(/.{2}/g, '$& ')).trimEnd()
    // Any other country code: pair the digits after the '+' (best effort)
    return ('+' + digits.replace(/.{2}/g, '$& ')).trimEnd()
  }
  return text.replace(/.{2}/g, '$& ').trim()
}

export const validatePhoneNumber = (text: string) => {
  if (text.match(/^(?:(?:\+|00)33|0)\s*[1-9](?:[\s.-]*\d{2}){4}$/gmi)) {
    return ""
  }
  return "Numéro invalide"
}

/** TVA contained in a TTC amount: montant × 0,2/1,2. */
export const tvaFromTtc = (ttc: number) => ttc * (0.2 / 1.2);

const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Bill arithmetic. Lot prices are TTC (their TVA = price × 0,2/1,2). The fee is
 * TTC too: feeRate% of the TTC lot total, with its TVA included in the fee
 * (fee TVA = fee × 0,2/1,2). Total = TTC lot total + TTC fee (+ frais en sus).
 * Every part is rounded to centimes and subtotals sum the rounded parts, so the
 * printed lines always add up to the printed totals on the bill.
 */
export const computeBillTotals = (totalAmount: number, feeRate: number, fraisEnSus = 0) => {
  const ttc = round2(totalAmount);
  const frais = round2(ttc * feeRate / 100);
  const fraisEnSusRounded = round2(fraisEnSus);
  const tvaFraisEnSus = round2(fraisEnSusRounded * 0.2);
  const sousTotal2 = round2(frais + fraisEnSusRounded + tvaFraisEnSus);
  return {
    frais,
    tvaFrais: round2(tvaFromTtc(frais)),
    tvaFraisEnSus,
    sousTotal2,
    total: round2(ttc + sousTotal2),
    dontTva: round2(tvaFromTtc(ttc))
  };
};
