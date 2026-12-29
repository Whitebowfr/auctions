import { Alert, AlertTitle, Button } from '@mui/material';
import type { ReactNode } from 'react';

type ErrorAlertProps = {
  error: ReactNode;
  onRetry?: () => void;
  title?: string;
};

const ErrorAlert = ({ error, onRetry, title = 'Erreur' }: ErrorAlertProps) => {
  return (
    <Alert 
      severity="error" 
      sx={{ 
        borderRadius: '12px',
        mb: 2
      }}
      action={
        onRetry && (
          <Button color="inherit" size="small" onClick={onRetry}>
            Réessayer
          </Button>
        )
      }
    >
      <AlertTitle>{title}</AlertTitle>
      {error}
    </Alert>
  );
};

export default ErrorAlert;