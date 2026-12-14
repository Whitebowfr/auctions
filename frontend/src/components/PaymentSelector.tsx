import { Select, MenuItem } from '@mui/material';
import styles from './ModernDialog.module.css';

function PaymentSelector({ value, onChange }: { value: number | null; onChange: (value: number) => void }) {
  return (
    <Select
      value={value}
      onChange={(e) => onChange(e.target.value as number)}
      className={styles.modernTextField}
    >
      <MenuItem value={1} selected>Payé</MenuItem>
      <MenuItem value={2}>Payé par carte</MenuItem>
      <MenuItem value={3}>Payé en espèces</MenuItem>
      <MenuItem value={4}>Payé par chèque</MenuItem>
    </Select>)
}

export default PaymentSelector;
