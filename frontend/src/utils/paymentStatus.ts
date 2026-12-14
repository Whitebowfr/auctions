const API = process.env.REACT_APP_URL || 'http://localhost:8080/api';

/**
 * Set a participation's payment status.
 * @param {number} participationId
 * @param {boolean | number | null} paid
 *   null  = no bill generated
 *   false = bill generated, unpaid
 *   true  = paid
 *   number = PaymentStatus value (see types.ts)
 */
export const setParticipationPaymentStatus = async (participationId: number, paid?: boolean | number | null) => {
  const res = await fetch(`${API}/participation/${participationId}/payment`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paid })
  });
  if (!res.ok) throw new Error(`Failed to update payment status: ${res.status}`);
  return res.json();
};
