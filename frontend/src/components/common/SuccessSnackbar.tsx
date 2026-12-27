import { Snackbar, Alert } from '@mui/material';
import { useEffect, useState } from 'react';
import { useAuction } from '../../context/AuctionContext.tsx';

/**
 * Transient confirmation for successful operations (notifySuccess). The
 * notice carries a nonce so the same text fired twice in a row still
 * re-opens the snackbar.
 */
const SuccessSnackbar = () => {
  const { notice } = useAuction();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (notice) setOpen(true);
  }, [notice]);

  if (!notice) return null;
  return (
    <Snackbar
      open={open}
      autoHideDuration={4000}
      onClose={() => setOpen(false)}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert onClose={() => setOpen(false)} severity="success" sx={{ width: '100%' }}>
        {notice.text}
      </Alert>
    </Snackbar>
  );
};

export default SuccessSnackbar;