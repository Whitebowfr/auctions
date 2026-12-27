import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, TextField } from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import { Packer } from 'docx';
import { useState } from 'react';
import { Enchere } from '../../../../types.ts';
import dialogStyles from '../ModernDialog.module.css';
import { useAuction } from '../../context/AuctionContext.tsx';
import { apiService } from '../../services/api.ts';
import { buildSalesFromBundles } from '../../context/AuctionContext.tsx';
import { downloadDocx, generateClosingReport } from '../../utils/pdfUtils.ts';

type Props = {
  enchere: Enchere | null;
  open: boolean;
  onClose: () => void;
};

/** PV de vente customization + generation, shared by the home cards and the sale detail. */
const ClosingReportDialog = ({ enchere, open, onClose }: Props) => {
  const { notify } = useAuction();
  const [reportOptions, setReportOptions] = useState({
    bodyText: '',
    address: '',
    auctioneerName: 'Me R. GRANIER ou Me L. DAVID, Commissaire de Justice Associé(e) à la SCP R. GRANIER - L. DAVID, près le Tribunal Judiciaire d\'AGEN, demeurant 66 rue de la République 47200 MARMANDE',
    clientName: '',
    agissantEnVertu: `D'un jugement rendu par le Tribunal de commerce d'AGEN en date du 18.09.2024, nous commetant aux fins de procéder à la vente aux enchères publiques de l'actif de la société ci-dessous.`
  });

  const handleGenerateReport = async () => {
    if (!enchere) return;
    try {
      // The list endpoint carries no lots/participants: always rebuild from the server
      const [full, participants] = await Promise.all([
        apiService.getAuction(enchere.id),
        apiService.getParticipants(enchere.id)
      ]);
      const sales = buildSalesFromBundles(full.bundles || []).map(lot => ({
        bundleId: lot.id,
        bundleName: lot.name || `Lot #${lot.id}`,
        participantId: lot.soldToId,
        participantName: participants.find(p => p.client?.id === lot.soldToId)?.client?.name || 'Inconnu',
        finalPrice: lot.finalPrice
      }));
      const enriched = sales.map((s: any) => ({
        ...s,
        bundle: (full.bundles || []).find((b: any) => b.id === s.bundleId) || null
      }));
      const doc = generateClosingReport({ ...full, participants }, enriched, reportOptions);
      const filename = `pv-vente-${enchere.name.replace(/\s+/g, '-').toLowerCase()}.docx`;
      const blob = await Packer.toBlob(doc);
      downloadDocx(blob, filename);
      onClose();
    } catch (e) {
      console.error('Failed to generate report:', e);
      notify('Échec de la génération du PV. Voir la console pour détails.', 'error');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth className={dialogStyles.modernDialog}>
      <DialogTitle className={dialogStyles.dialogTitle}>
        PV de vente — {enchere?.name}
      </DialogTitle>
      <DialogContent className={dialogStyles.dialogContent}>
        <Grid container spacing={3} sx={{ mt: 0.5 }}>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              multiline
              rows={4}
              label="Nom & coordonnées du commissaire-priseur (colonne gauche)"
              value={reportOptions.auctioneerName}
              onChange={(e) => setReportOptions(prev => ({ ...prev, auctioneerName: e.target.value }))}
              className={dialogStyles.modernTextField}
              placeholder={"S.C.P R. GRANIER - L. DAVID\nCommissaires de Justice associés\n66, rue de la République\nTél : 05 53 64 12 59"}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              multiline
              rows={2}
              label="À la demande de (client)"
              value={reportOptions.clientName}
              onChange={(e) => setReportOptions(prev => ({ ...prev, clientName: e.target.value }))}
              className={dialogStyles.modernTextField}
              placeholder="M. / Mme ..., demeurant ..."
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              multiline
              rows={3}
              label="Agissant en vertu de"
              value={reportOptions.agissantEnVertu}
              onChange={(e) => setReportOptions(prev => ({ ...prev, agissantEnVertu: e.target.value }))}
              className={dialogStyles.modernTextField}
              placeholder="D'un jugement rendu par le Tribunal de ... en date du ..."
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              multiline
              rows={3}
              label="Adresse de la vente"
              value={reportOptions.address}
              onChange={(e) => setReportOptions(prev => ({ ...prev, address: e.target.value }))}
              className={dialogStyles.modernTextField}
              placeholder="Adresse du lieu de la vente..."
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions className={dialogStyles.dialogActions}>
        <Button onClick={onClose}>Annuler</Button>
        <Button onClick={handleGenerateReport} variant="contained" startIcon={<PictureAsPdfIcon />}>
          Générer le PDF
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ClosingReportDialog;