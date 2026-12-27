export const formatCurrency = (value: number | string | undefined) => {
  return Number(value || 0).toFixed(2) + " €";
};

export const formatDate = (dateString: string | undefined) => {
  return new Date(dateString ?? '').toLocaleDateString("fr-FR");
};

export const formatAsPhoneNumber = (text: string) => {
  text = text.replaceAll(' ', '')
  if (text.length < 4) return text
  let output = ""
  if (text[0] === "+") {
    output = "+" + text[1] + text[2] + ' ' + text[3] + ' '
    text = text.substring(4)
  }
  output += text.replace(/.{2}/g, '$& ')
  output = output.trim()
  return output
}

export const validatePhoneNumber = (text: string) => {
  if (text.match(/^(?:(?:\+|00)33|0)\s*[1-9](?:[\s.-]*\d{2}){4}$/gmi)) {
    return ""
  }
  return "Numéro invalide"
}

/**
 * Bill arithmetic. Adjudication prices are TTC (included TVA = montant × 0,2/1,2);
 * fees are HT, with 20% TVA added on the fee amount (same for "frais en sus").
 */
export const computeBillTotals = (totalAmount: number, feeRate: number, fraisEnSus = 0) => {
  const frais = totalAmount * feeRate / 100;
  const tvaFrais = frais * 0.2;
  const tvaFraisEnSus = fraisEnSus * 0.2;
  const sousTotal2 = frais + tvaFrais + fraisEnSus + tvaFraisEnSus;
  return {
    frais,
    tvaFrais,
    tvaFraisEnSus,
    sousTotal2,
    total: totalAmount + sousTotal2,
    dontTva: totalAmount * (0.2 / 1.2)
  };
};
