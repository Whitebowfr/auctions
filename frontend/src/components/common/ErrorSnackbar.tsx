import { Snackbar, Alert } from '@mui/material';
import { useEffect, useState } from 'react';
import { useAuction } from '../../context/AuctionContext.tsx';

/**
 * Transient notification for the last failed operation. Every context
 * operation funnels its errors into the shared `error` state, so one
 * snackbar covers every page (including the ones without ErrorAlert).
 */
const ErrorSnackbar = () => {
  const { error } = useAuction();
  const [open, setOpen] = useState(false);

  // runOperation resets error to null before each operation, so the same
  // error failing twice in a row still re-triggers this effect
  useEffect(() => {
    if (error) setOpen(true);
  }, [error]);

  if (!error) return null;
  return (
    <Snackbar
      open={open}
      autoHideDuration={6000}
      onClose={() => setOpen(false)}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert onClose={() => setOpen(false)} severity="error" sx={{ width: '100%' }}>
        {error}
      </Alert>
    </Snackbar>
  );
};

export default ErrorSnackbar;