import {
  Email,
  Home,
  Inventory2,
  Receipt,
  ShoppingCart,
  Smartphone,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Paper,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import BillCustomizationDialog from '../../components/participants/BillCustomizationDialog.tsx';
import EmptyState from '../../components/common/EmptyState.tsx';
import PageHeader from '../../components/common/PageHeader.tsx';
import StatCard from '../../components/common/StatCard.tsx';
import { useAuction } from '../../context/AuctionContext.tsx';
import { apiService } from '../../services/api.ts';
import { formatCurrency, computeBillTotals } from '../../utils/formatters.ts';
import { filterPurchasesForBill } from '../../utils/participantUtils.ts';
import { downloadPDF, generateAndDownloadBill, generateParticipantBill } from '../../utils/pdfUtils.ts';
import styles from './ParticipantDetail.module.css';

const ParticipantDetail = () => {
  const { auctionId, participantId } = useParams();
  const navigate = useNavigate();
  const { encheres, loadSpecificEnchere, notify } = useAuction();

  const auction = encheres.find(a => a.id === parseInt(auctionId!));
  const participant = (auction?.participants ?? []).find(p => p.client?.id === parseInt(participantId!));

  const [billDialog, setBillDialog] = useState(false);

  // The auction list in context carries no participants: reload the full enchere
  // on a direct visit or a page refresh (F5), like AuctionDetail does.
  useEffect(() => {
    if (auctionId && (auction?.participants?.length ?? 0) === 0) {
      loadSpecificEnchere(parseInt(auctionId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auctionId]);

  if (!auction) {
    return (
      <Box className={styles.container}>
        <Alert severity="error">Enchère non trouvée.</Alert>
      </Box>
    );
  }

  if (!participant) {
    return (
      <Box className={styles.container}>
        <Alert severity="error">Participant non trouvé.</Alert>
      </Box>
    );
  }

  // The backend normalizer guarantees a client on every participation row
  const pClient = participant.client!;

  // Get all sales for this participant in this auction
  const participantSales = (auction.bundles ?? []).filter(sale => sale.soldTo?.id === pClient.id);

  // Calculate totals using the correct field names (same arithmetic as the bill: computeBillTotals)
  const totalSpent = participantSales.reduce((sum, sale) => sum + (sale.finalPrice || 0), 0);
  const billTotals = computeBillTotals(totalSpent, auction.managementFeeRate!);
  const totalOwed = billTotals.total;
  const honorairesTtc = billTotals.frais; // fees are TTC
  const totalItems = participantSales.length;

  // Get bundle details for each purchase
  const purchaseDetails = participantSales.map(sale => {
    const bundle = (auction.bundles ?? []).find(b => b.id === sale.id);
    return {
      ...sale,
      bundle: bundle
    };
  });


  const handleGenerateBill = async (customizations: any) => {
    const participationId = participant.id;
    // If the dialog passed selectedSaleIds, filter the purchaseDetails accordingly
    let filteredPurchases = purchaseDetails;
    if (customizations && Array.isArray(customizations.selectedSaleIds)) {
      filteredPurchases = filterPurchasesForBill(purchaseDetails, customizations.selectedSaleIds);
      if (filteredPurchases.length === 0) {
        // No purchases selected — warn the user and abort
        notify('Veuillez sélectionner au moins un lot à inclure dans la facture.', 'warning');
        return;
      }
    }

    if (!participationId) {
      // fallback: no participation_id available, just download without marking
      const doc = generateParticipantBill(participant, filteredPurchases, auction, customizations);
      downloadPDF(doc, `facture-${pClient.name.replace(/\s+/g, '-').toLowerCase()}-${auction.id}.pdf`);
      return;
    }

    await generateAndDownloadBill(
      participant,
      participationId,
      filteredPurchases,
      auction,
      customizations,
      (message) => notify(message, 'error')
    );
    // Reload the full enchere: loadEncheres() would drop participants from context
    await loadSpecificEnchere(parseInt(auctionId!));
  };

  const handleResetPaymentStatus = async () => {
    const participationId = participant.id;
    if (!participationId) return;
    try {
      await apiService.setParticipationPaymentStatus(participationId, null);
      await loadSpecificEnchere(parseInt(auctionId!));
    } catch (e) {
      console.error('[ParticipantDetail] Failed to reset payment status:', e);
    }
  };

  return (
    <Box className={styles.container}>
      <PageHeader
        backTo={`/auction/${auction.id}?tab=participants`}
        backLabel="Retourner à la liste des participants"
        actions={
          <Button
            variant="outlined"
            color="primary"
            onClick={() => navigate(`/clients/${participant.client!.id}`)}
            sx={{ textTransform: 'none' }}
          >
            Fiche client globale
          </Button>
        }
      />

      <Box className={styles.header}>
        <Paper className={styles.participantInfo}>
          <Typography variant="h3" className={styles.participantName}>
            {pClient.name}
          </Typography>

          <Box className={styles.bidderNumber}>
            Numéro #{participant.localNumber}
          </Box>

          <Box className={styles.contactInfo}>
            <Box className={styles.contactItem}>
              <Email color="action" />
              <Typography>{pClient.email || "Pas d'email renseigné"}</Typography>
            </Box>
            <Box className={styles.contactItem}>
              <Smartphone color="action" />
              <Typography>{pClient.phone || 'Pas de numéro renseigné'}</Typography>
            </Box>
            <Box className={styles.contactItem}>
              <Home color="action" />
              <Typography>{pClient.address || "Pas d'adresse renseignée"}</Typography>
            </Box>
          </Box>
        </Paper>
      </Box>

      {/* Summary Statistics */}
      <Box className={styles.summaryGrid} sx={{ mt: 2 }}>
        <StatCard raised value={totalItems} label="Nombre de lots achetés" valueColor="primary.main" />
        <StatCard raised value={formatCurrency(totalSpent)} label="Total Adjudications" valueColor="success.main" />
      </Box>

      {/* Action Buttons */}
      <Box className={styles.actionButtons} sx={{ display: 'flex', gap: 2, mt: 3, mb: 4 }}>
        <Button
          variant="contained"
          color="primary"
          startIcon={<Receipt />}
          onClick={() => setBillDialog(true)}
          sx={{
            borderRadius: '999px',
            px: 4,
            py: 1.5,
            fontSize: '1rem',
            textTransform: 'none',
            fontWeight: 700,
            boxShadow: '0 6px 10px rgba(37, 99, 235, 0.25)',
            '&:hover': {
              boxShadow: '0 10px 18px rgba(37, 99, 235, 0.35)',
              transform: 'translateY(-2px)'
            },
            transition: 'all 0.2s'
          }}
        >
          Générer la facture
        </Button>

        {participant.paid !== null && participant.paid !== undefined && (
          <Button
            variant="outlined"
            color="warning"
            onClick={handleResetPaymentStatus}
            sx={{
              textTransform: 'none',
              fontWeight: 500,
              borderRadius: '999px',
              px: 3,
            }}
          >
            Réinitialiser statut facture
          </Button>
        )}
      </Box>

      {/* Purchases Section */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <ShoppingCart color="primary" style={{ transform: "translateY(-.5rem)" }} />
        <Typography variant="h4" className={styles.sectionTitle}>
          Achats (sur cette vente)
        </Typography>
      </Box>

      {purchaseDetails.length === 0 ? (
        <EmptyState
          icon={<Inventory2 />}
          title="Pas encore d'achats"
          description="Ce participant n'a pas encore acheté d'article sur cette vente."
        />
      ) : (
        <>
          <Box className={styles.purchaseGrid}>
            {purchaseDetails.map((purchase) => (
              <Card key={purchase.id} className={styles.purchaseCard}>
                <CardContent className={styles.purchaseCardContent}>
                  <Typography variant="h6" className={styles.bundleName}>
                    Lot N. {purchase.bundle?.number || "?"} - {purchase.bundle?.name || `Lot #${purchase.id}`}
                  </Typography>

                  <Box sx={{ mt: 2 }}>
                    <Typography className={styles.finalPrice}>
                      Montant adjugé : <br />{formatCurrency(purchase.finalPrice)}
                    </Typography>
                  </Box>

                </CardContent>
              </Card>
            ))}
          </Box>

          <Paper className={styles.totalOwed}>
            <Typography className={styles.totalOwedLabel} variant='h5'>
              Montant total dû :
            </Typography>
            <Typography variant="h3" className={styles.totalOwedAmount}>
              {formatCurrency(totalOwed)}
            </Typography>
            <Typography className={styles.summaryLabel}>
              (Dont Honoraires : {formatCurrency(honorairesTtc)} TTC)
            </Typography>
          </Paper>
        </>
      )}

      <BillCustomizationDialog
        open={billDialog}
        onClose={() => setBillDialog(false)}
        onGenerate={handleGenerateBill}
        participant={participant}
        auction={auction}
      />
    </Box>
  );
};

export default ParticipantDetail;
