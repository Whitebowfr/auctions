import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography
} from '@mui/material';
import React, { useState } from 'react';
import styles from '../ModernDialog.module.css';
import PaymentSelector from '../PaymentSelector.tsx';
import { salesOfParticipant } from '../../utils/participantUtils.ts';
import { formatCurrency } from '../../utils/formatters.ts';

type BillCustomizationDialogProps = {
  open: boolean;
  onClose: () => void;
  onGenerate: (customizations: Record<string, any>) => void;
  // Loose shape: callers pass a Participation (client nested under `client`).
  participant?: { id?: number; paid?: number | null; client?: { id?: number; name?: string; email?: string; address?: string; phone?: string } } | null;
  auction?: { name?: string; sales?: any[]; bundles?: any[] } | null;
};

// Built from the CURRENT participant every time the dialog opens, so switching
  // participants (the component stays mounted) never reuses stale data
const initialCustomizations = (participant: NonNullable<BillCustomizationDialogProps['participant']>, auction: NonNullable<BillCustomizationDialogProps['auction']>) => ({
  title: `Facture - ${participant.client?.name || 'Client'}`,
  includeNotes: false,
  // Start from the current payment status so regenerating a bill never
  // silently resets a participant already marked as paid
  paid: participant.paid ?? 0,
  footer: `${auction.name || 'Vente aux enchères'} - Le ${new Date().toLocaleDateString("fr-FR")}`,
  name: participant.client?.name || '',
  email: participant.client?.email || '',
  address: participant.client?.address || '',
  phone: participant.client?.phone || '',
  fraisEnSus: 0,
});

const BillCustomizationDialog = ({
  open,
  onClose,
  onGenerate,
  participant,
  auction
}: BillCustomizationDialogProps) => {
  const [customizations, setCustomizations] = useState<Record<string, any>>(() =>
    participant && auction ? initialCustomizations(participant, auction) : {}
  );

  const [purchases, setPurchases] = useState<any[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  // Initialize customizations and purchases from the CURRENT participant each time the dialog opens
  React.useEffect(() => {
    if (!open || !participant || !auction) return;
    setCustomizations(initialCustomizations(participant, auction));
    const participantSales = salesOfParticipant(auction.sales || [], participant);
    // Map to include bundle details if available
    const detailed = participantSales.map((sale: any) => ({ ...sale, bundle: (auction.bundles || []).find((b: any) => b.id === sale.bundleId) }));
    setPurchases(detailed);
    // default select all
    const sel: Record<string, boolean> = {};
    detailed.forEach((s: any) => { sel[s.bundleId] = true; });
    setSelected(sel);
  }, [open, participant, auction]);

  const handleChange = (field: string, value: any) => {
    console.log(field, value, customizations)
    setCustomizations({
      ...customizations,
      [field]: value
    });
  };

  const handleGenerate = () => {
    // include selected sale ids in customizations so caller can filter purchases
    const selectedSaleIds = Object.keys(selected).filter(k => selected[k]).map(k => parseInt(k));
    onGenerate({ ...customizations, selectedSaleIds });
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      className={styles.modernDialog}
    >
      <DialogTitle className={styles.dialogTitle}>
        Personnaliser la facture
      </DialogTitle>
      <DialogContent className={styles.dialogContent}>
        <Grid container spacing={3} sx={{ mt: 0.5 }}>
          <Grid sx={{ xs: 12 }}>
            <TextField
              fullWidth
              label="Titre de la facture"
              value={customizations.title}
              onChange={(e) => handleChange('title', e.target.value)}
              className={styles.modernTextField}
            />
          </Grid>

          <Grid sx={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="Nom affiché"
              value={customizations.name}
              onChange={(e) => handleChange('name', e.target.value)}
              className={styles.modernTextField}
            />
          </Grid>

          <Grid sx={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="Email affiché"
              value={customizations.email}
              onChange={(e) => handleChange('email', e.target.value)}
              className={styles.modernTextField}
            />
          </Grid>

          <Grid sx={{ xs: 12 }}>
            <TextField
              fullWidth
              label="Pied de page"
              value={customizations.footer}
              onChange={(e) => handleChange('footer', e.target.value)}
              className={styles.modernTextField}
            />
          </Grid>

          <Grid sx={{ xs: 12 }}>
            <TextField
              fullWidth
              label="Adresse affichée"
              value={customizations.address}
              onChange={(e) => handleChange('address', e.target.value)}
              multiline
              minRows={2}
              maxRows={4}
              className={styles.modernTextField}
            />
          </Grid>

          <Grid sx={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="Téléphone affiché"
              value={customizations.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
              className={styles.modernTextField}
            />
          </Grid>

          <Grid sx={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="Frais en sus"
              value={customizations.fraisEnSus}
              onChange={(e) => handleChange('fraisEnSus', e.target.value)}
              className={styles.modernTextField}
              type="number"
              slotProps={{
                input: {
                  endAdornment: <Box component="span" sx={{ ml: 1 }}>€</Box>
                }
              }}
              placeholder='Hors TVA'
            />
          </Grid>

          <Grid sx={{ xs: 12, sm: 6 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={customizations.paid > 0}
                  onChange={(e) => handleChange('paid', e.target.checked ? 1 : 0)}
                  color="success"
                />
              }
              label="Marqué comme payé"
            />
            {
              customizations.paid >= 1 ?
                <PaymentSelector value={customizations.paid} onChange={(value) => handleChange('paid', value)} />
                : null
            }
          </Grid>

          {/* Purchases selection table */}
          <Grid sx={{ xs: 12 }}>
            <Box sx={{ mt: 2, mb: 1 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Sélectionnez les lots à inclure dans la facture</Typography>
            </Box>
            <TableContainer component={Paper} sx={{ maxHeight: 260 }}>
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox"></TableCell>
                    <TableCell>N. Lot</TableCell>
                    <TableCell>Nom</TableCell>
                    <TableCell align="right">Prix (TTC)</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {purchases.map((p) => (
                    <TableRow key={p.bundleId} hover>
                      <TableCell padding="checkbox">
                        <Checkbox
                          color="primary"
                          checked={!!selected[p.bundleId]}
                          onChange={(e) => setSelected({ ...selected, [p.bundleId]: e.target.checked })}
                        />
                      </TableCell>
                      <TableCell>{p.bundle?.number ?? p.bundleId}</TableCell>
                      <TableCell>{p.bundleName || `Lot #${p.bundleId}`}</TableCell>
                      <TableCell align="right">{p.finalPrice != null ? formatCurrency(p.finalPrice) : '-'}</TableCell>
                    </TableRow>
                  ))}
                  {purchases.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} align="center">Aucun achat pour ce participant sur cette vente.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>


        </Grid>
      </DialogContent>
      <DialogActions className={styles.dialogActions}>
        <Button
          onClick={onClose}
          className={styles.secondaryButton}
        >
          Annuler
        </Button>
        <Button
          onClick={handleGenerate}
          variant="contained"
          className={styles.primaryButton}
        >
          Générer la facture
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default BillCustomizationDialog;
