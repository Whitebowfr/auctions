import { createTheme } from '@mui/material/styles';

/**
 * Single source of truth for the app's visual identity.
 *
 * Palette: deep bordeaux primary over warm-neutral stone tones — sober,
 * judicial, deliberately off the default blue-SaaS look. Semantic colors
 * (emerald/amber/red) stay distinct from the primary. Buttons are never
 * uppercased app-wide (typography.button.textTransform).
 */
const theme = createTheme({
  palette: {
    primary: {
      main: '#8b2635',
      dark: '#6e1f2b',
    },
    secondary: {
      main: '#57534e',
    },
    error: {
      main: '#dc2626',
    },
    warning: {
      main: '#d97706',
    },
    success: {
      main: '#059669',
    },
    background: {
      default: '#f7f6f4',
      paper: '#ffffff',
    },
    text: {
      primary: '#1c1917',
      secondary: '#57534e',
    },
    divider: '#e7e5e4',
  },
  shape: {
    borderRadius: 8,
  },
  typography: {
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    h1: { fontSize: '2rem', fontWeight: 700 },
    h2: { fontSize: '1.75rem', fontWeight: 700 },
    h3: { fontSize: '1.5rem', fontWeight: 700 },
    h4: { fontSize: '1.375rem', fontWeight: 700 },
    h5: { fontSize: '1.125rem', fontWeight: 600 },
    h6: { fontSize: '1rem', fontWeight: 600 },
    button: {
      textTransform: 'none',
      fontWeight: 500,
    },
  },
  components: {
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 10,
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontWeight: 500,
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          border: '1px solid #e2e8f0',
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontWeight: 600,
          color: '#475569',
        },
      },
    },
  },
});

export default theme;