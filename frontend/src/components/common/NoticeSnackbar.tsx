import { Snackbar, Alert } from '@mui/material';
import { useEffect, useState } from 'react';
import { useAuction } from '../../context/AuctionContext.tsx';

const AUTO_HIDE: Record<'success' | 'error' | 'warning', number> = {
  success: 4000,
  warning: 6000,
  error: 8000,
};

/**
 * Transient notification for the context's notice (notify). The notice
 * carries a nonce so the same text fired twice in a row still re-opens it.
 */
const NoticeSnackbar = () => {
  const { notice } = useAuction();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (notice) setOpen(true);
  }, [notice]);

  if (!notice) return null;
  return (
    <Snackbar
      open={open}
      autoHideDuration={AUTO_HIDE[notice.severity]}
      onClose={() => setOpen(false)}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert onClose={() => setOpen(false)} severity={notice.severity} sx={{ width: '100%' }}>
        {notice.text}
      </Alert>
    </Snackbar>
  );
};

export default NoticeSnackbar;