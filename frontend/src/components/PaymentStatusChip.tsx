import { Chip } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import HideSource from '@mui/icons-material/HideSource';
import { PaymentStatus } from '../../../types';

type PaymentStatusChipProps = {
  bought: boolean;
  paid: PaymentStatus;
}

/**
 * Shows payment status on a lot/bundle row.
 */
const PaymentStatusChip = ({ bought, paid }: PaymentStatusChipProps) => {
  if (!bought) return <Chip icon={<HideSource />} label="N/A" color="default" size="small" />

  let chipText: string;
  switch (paid) {
    case 0: chipText = 'Non payé'; break;
    case 1: chipText = 'Payé'; break;
    case 2: chipText = 'Payé par carte'; break;
    case 3: chipText = 'Payé en espèces'; break;
    case 4: chipText = 'Payé par chèque'; break;
    default: chipText = 'Payé'; break;
  }
  return paid > 0 ? (
    <Chip
      icon={<CheckCircleIcon />}
      label={chipText}
      color="success"
      size="small"
      sx={{ margin: '10px' }}
    />
  ) : (
    <Chip
      icon={<HourglassEmptyIcon />}
      label="Non payé"
      color="warning"
      size="small"
      sx={{ margin: '10px' }}
    />
  );
};

export default PaymentStatusChip;