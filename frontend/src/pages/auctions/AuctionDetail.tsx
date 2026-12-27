import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import CircularProgress from '@mui/material/CircularProgress';
import EditIcon from '@mui/icons-material/Edit';
import GroupsIcon from '@mui/icons-material/Groups';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import {
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import Skeleton from '@mui/material/Skeleton';
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Client, Enchere, Lot, Participation, UnfinishedClient } from '../../../../types.ts';
import { parseLotNumber, sortLotsByNumber } from '../../utils/lotSorting.ts';
import EmptyState from '../../components/common/EmptyState.tsx';
import PageHeader from '../../components/common/PageHeader.tsx';
import ParticipantForm from '../../components/participants/ParticipantForm.tsx';
import PaymentStatusChip from '../../components/PaymentStatusChip.tsx';
import dialogStyles from '../../components/ModernDialog.module.css';
import tableStyles from '../../components/ModernTable.module.css';
import { useAuction } from '../../context/AuctionContext.tsx';
import ClosingReportDialog from '../../components/auctions/ClosingReportDialog.tsx';
import { apiService } from '../../services/api.ts';
import { computeBillTotals, formatCurrency } from '../../utils/formatters.ts';
import styles from './AuctionDetail.module.css';

type ParticipantFormType = Omit<Partial<Participation>, 'client'> & {
  client: Partial<Client>
}

const AuctionDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { encheres, setCurrentEnchere, addBundle, updateBundle, deleteBundle, addParticipant, deleteParticipant, addSale, clients, loadEncheres, loadSpecificEnchere, loading, notify, confirm, deleteEnchere } = useAuction();
  const auction = encheres.find((a: Enchere) => a.id === parseInt(id!));

  // Determine initial tab from query param (?tab=participants) or default to 0 (Lots)
  const searchParams = new URLSearchParams(location.search);
  const initialTab = searchParams.get('tab') === 'participants' ? 1 : 0;

  const [tabIndex, setTabIndex] = useState(initialTab);

  useEffect(() => {
    if (auction) setCurrentEnchere(auction);
  }, [auction, setCurrentEnchere]);

  // If the auction is not present or lacks details, load it when this page mounts.
  // Only [id]: `auction` and `loadSpecificEnchere` change identity on every render,
  // so depending on them would re-fetch forever for an empty sale.
  useEffect(() => {
    if (!id) return;
    const numericId = parseInt(id);
    if (!auction || ((auction.participants?.length || 0) === 0 && (auction.bundles?.length || 0) === 0)) {
      loadSpecificEnchere(numericId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Bundles inline edit state
  const [bundlePrices, setBundlePrices] = useState<Record<number, any>>({});
  const [bundleBuyers, setBundleBuyers] = useState<Record<number, any>>({});

  // Inline add row state
  const [newBundleName, setNewBundleName] = useState('');
  const [newBundleStartingPrice, setNewBundleStartingPrice] = useState(0);
  const [newBundleNumber, setNewBundleNumber] = useState('');

  // Participant form state (show inline)
  const [participantForm, setParticipantForm] = useState<ParticipantFormType>({ client: { name: '', email: '', phone: '', address: '', notes: '' }, localNumber: -1 });
  const [selectedParticipant, setSelectedParticipant] = useState<Participation | null>(null);

  const [submitting, setSubmitting] = useState(false);

  // Tiny transient hint shown after an inline table edit is saved
  const [saveHint, setSaveHint] = useState(false);
  const saveHintTimer = useRef<number | undefined>(undefined);
  const flashSaved = () => {
    setSaveHint(true);
    window.clearTimeout(saveHintTimer.current);
    saveHintTimer.current = window.setTimeout(() => setSaveHint(false), 1400);
  };
  useEffect(() => () => window.clearTimeout(saveHintTimer.current), []);

  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);

  const handleDeleteSale = async () => {
    if (!auction) return;
    if (await confirm('Supprimer cette vente et toutes les données associées ?')) {
      await deleteEnchere(auction.id);
      navigate('/auctions');
    }
  };
  const [transferTargetId, setTransferTargetId] = useState<number | null>(null);
  const [transfering, setTransfering] = useState(false);

  // Inline bundle edit state (number + name)
  const [editingBundleId, setEditingBundleId] = useState<number | null>(null);
  const [editFields, setEditFields] = useState({ number: '', name: '' });

  // Filter participants with no purchases
  const [filterNoBuys, setFilterNoBuys] = useState(false);

  useEffect(() => {
    if (!auction) return;

    const prices: Record<number, any> = {};
    const buyers: Record<number, any> = {};
    (auction.bundles ?? []).forEach(b => {
      prices[b.id] = b.finalPrice ?? b.startingPrice ?? '';
      buyers[b.id] = b.soldTo?.id ?? '';
    });
    setBundlePrices(prices);
    setBundleBuyers(buyers);
  }, [auction]);

  if (!auction) {
    return (
      <Box className={styles.container}>
        <Skeleton width={320} height={44} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={48} sx={{ borderRadius: '12px', mb: 3 }} />
        <Skeleton variant="rectangular" height={320} sx={{ borderRadius: '12px' }} />
      </Box>
    );
  }

  const visibleParticipants = (auction.participants ?? [])
    .filter(p => !filterNoBuys || (auction.bundles ?? []).some(s => s.soldTo?.id === p.client?.id));

  // The Facture column only means something once the client bought a lot here:
  // everyone else is N/A, even when paid is 0 (the default for new participants)
  const hasPurchases = (clientId?: number) =>
    (auction.bundles ?? []).some(b => (b.soldToId ?? b.soldTo?.id) === clientId);


  const getNextBundleNumber = () => {
    if (!auction || !auction.bundles || auction.bundles.length === 0) {
      return '1';
    }
    const sorted = sortLotsByNumber(auction.bundles);
    const last = sorted[sorted.length - 1];
    return String(parseLotNumber(last.number, last.id).base + 1);
  };

  const handleAddBundleInline = async () => {
    if (!newBundleName) return;
    setSubmitting(true);
    try {
      const created = await addBundle(auction.id, {
        number: newBundleNumber || getNextBundleNumber(),
        name: newBundleName,
        startingPrice: newBundleStartingPrice
      });
      // optimistically set value for the new bundle so the starting price appears as a value
      if (created && created.id) {
        setBundlePrices(prev => ({ ...prev, [created.id]: created.startingPrice ?? newBundleStartingPrice }));
        setBundleBuyers(prev => ({ ...prev, [created.id]: '' }));
      }
      setNewBundleName('');
      setNewBundleStartingPrice(0);
      setNewBundleNumber('');
    } catch (e) {
      // context handles
    } finally {
      setSubmitting(false);
    }
  };

  const startEditingBundle = (bundle: Lot) => {
    setEditingBundleId(bundle.id);
    setEditFields({
      // Pre-fill with existing display value: prefer custom number, fallback to id
      number: String(bundle.number) ?? String(bundle.id),
      name: bundle.name || ''
    });
  };

  const cancelEditingBundle = () => {
    setEditingBundleId(null);
    setEditFields({ number: '', name: '' });
  };

  const saveEditingBundle = async (bundle: Lot) => {
    // If user left number empty, fall back to existing number or id
    const newNumberRaw = editFields.number && editFields.number.trim() !== ''
      ? editFields.number.trim()
      : (bundle.number ?? String(bundle.id));
    const newNumber = newNumberRaw;
    const newName = editFields.name || '';

    // If nothing changed, just exit edit mode
    if (newNumber === (bundle.number ?? String(bundle.id)) && newName === (bundle.name || '')) {
      cancelEditingBundle();
      return;
    }

    setSubmitting(true);
    try {
      await updateBundle({
        enchereId: bundle.enchereId,
        id: bundle.id,
        number: newNumber,
        name: newName,
        startingPrice: bundle.startingPrice,
      });
      cancelEditingBundle();
      flashSaved();
    } catch (e) {
      // handled in context
      setSubmitting(false);
    }
  };

  const handleAddBundleOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (newBundleName) handleAddBundleInline();
    }
  };

  const handleSubmitParticipant = async () => {
    setSubmitting(true);
    try {
      // Build a fresh payload (no state mutation). When no client id is set,
      // addParticipant creates the client first via addOrUpdateClient.
      const participantPayload: ParticipantFormType = {
        ...participantForm,
        client: { ...participantForm.client, id: selectedParticipant?.id ?? participantForm.client?.id }
      };
      // The form keeps every client field optional; the backend validates ('Le nom est requis')
      await addParticipant(auction.id, participantPayload as { client: UnfinishedClient; localNumber?: number });
      setParticipantForm({ client: { name: '', email: '', phone: '', address: '', notes: '' }, localNumber: -1 });
      setSelectedParticipant(null);
    } catch (e) {
      // error handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormChange = (field: string, value: any) => {
    setParticipantForm(prev =>
      field === 'localNumber'
        ? { ...prev, localNumber: Number(value) }
        : { ...prev, client: { ...prev.client, [field]: value } }
    );
  };

  const handleParticipantSelect = async (_: React.SyntheticEvent, value: any) => {
    // value can be an object from availableParticipants or a 'create' option
    if (!value) {
      setSelectedParticipant(null);
      setParticipantForm({ client: { name: '', email: '', phone: '', address: '', notes: '' }, localNumber: -1 });
      return;
    }

    if (typeof value === 'string') {
      // freeSolo string -> new participant
      setSelectedParticipant(null);
      setParticipantForm(prev => ({ ...prev, client: { ...prev.client, name: value } }));
      return;
    }

    if (value.isAddOption) {
      // Add new name
      setSelectedParticipant(null);
      setParticipantForm(prev => ({ ...prev, client: { ...prev.client, name: value.inputValue } }));
      return;
    }

    // existing participant selected -> prefill form but do NOT auto-add
    setSelectedParticipant(value);
    setParticipantForm({
      client: {
        name: value.name || '',
        email: value.email || '',
        phone: value.phone || '',
        address: value.address || '',
        // Keep the client's stored notes: the submit updates the whole client object
        notes: value.notes || ''
      },
      localNumber: value.localNumber ? value.localNumber : -1
    });
  };

  const handleTabChange = (_: any, newValue: any) => {
    setTabIndex(newValue);
    // Keep the tab in the URL so a refresh (or share) lands on the same tab
    const params = new URLSearchParams(location.search);
    if (newValue === 1) params.set('tab', 'participants');
    else params.delete('tab');
    navigate(`${location.pathname}?${params.toString()}`, { replace: true });
  };

  // (old bundle-edit helpers removed; using bundlePrices/bundleBuyers + addSale instead)

  const handlePriceChange = (bundleId: number, value: any) => {
    setBundlePrices(prev => ({ ...prev, [bundleId]: value }));
  };

  const handlePriceBlur = async (bundleId: number) => {
    const buyerId = bundleBuyers[bundleId];
    const price = bundlePrices[bundleId];
    const newPrice = parseFloat(price);
    if (!Number.isFinite(newPrice)) return;
    const lot = (auction.bundles ?? []).find(b => b.id === bundleId);
    if (!lot) return;
    setSubmitting(true);
    try {
      if (!buyerId) {
        // Unsold lot: persist the edited starting price, don't drop the edit
        if (newPrice === lot.startingPrice) return;
        await updateBundle({ ...lot, startingPrice: newPrice });
        flashSaved();
        return;
      }
      // Nothing changed: skip the redundant re-sale (write + full reload)
      if (newPrice === (lot.finalPrice ?? lot.startingPrice)) return;
      await addSale({ enchereId: auction.id, bundleId, participantId: buyerId, finalPrice: newPrice });
      flashSaved();
    } catch (e) {
      // handled by context
    } finally {
      setSubmitting(false);
    }
  };

  const handleBuyerSelect = async (bundleId: number, participant: Participation | null) => {
    const lot = (auction.bundles ?? []).find(b => b.id === bundleId);
    // Clearing the select on a sold lot means unsell it (the controlled value
    // would otherwise snap back to the database on blur)
    if (!participant) {
      if (lot?.soldToId != null && await confirm('Retirer l’adjudication de ce lot ?')) {
        setSubmitting(true);
        try {
          await apiService.unsellBundle(bundleId);
          await loadSpecificEnchere(auction.id);
          notify('Adjudication retirée.');
        } catch (e) {
          // handled by context
        } finally {
          setSubmitting(false);
        }
      }
      return;
    }
    const participantId = participant.client!.id;
    // Re-adjuging to another buyer overwrites the previous sale: always confirm
    if (participantId && lot?.soldToId != null && lot.soldToId !== participantId
      && !await confirm("Ce lot est déjà adjugé à un autre acheteur. Remplacer l'adjudication ?")) {
      return;
    }
    setBundleBuyers(prev => ({ ...prev, [bundleId]: participantId }));

    const priceValue = bundlePrices[bundleId] || ((auction.bundles ?? []).find(b => b.id === bundleId)?.startingPrice);
    if (participantId && priceValue) {
      setSubmitting(true);
      try {
        await addSale({ enchereId: auction.id, bundleId, participantId, finalPrice: parseFloat(priceValue) });
        flashSaved();
      } catch (e) {
        // handled by context
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <Box className={styles.container}>
      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2 }}>
          <CircularProgress aria-label="chargement..." />
        </Box>
      )}
      {saveHint && (
        <Box className={styles.saveHint} role="status">Enregistré</Box>
      )}
      <PageHeader
        backTo="/" backLabel="Retour aux ventes" title={auction.name}
        actions={
          <>
            <Button size="small" variant="outlined" color="secondary" startIcon={<PictureAsPdfIcon />} onClick={() => setReportDialogOpen(true)} sx={{ textTransform: 'none' }}>
              PV de vente
            </Button>
            <Button size="small" variant="outlined" color="secondary" startIcon={<GroupsIcon />} onClick={() => setTransferDialogOpen(true)} sx={{ textTransform: 'none' }}>
              Dupliquer les participants
            </Button>
            <Button size="small" variant="outlined" color="error" startIcon={<DeleteIcon />} onClick={handleDeleteSale} sx={{ textTransform: 'none' }}>
              Supprimer
            </Button>
          </>
        }
      />

      <Paper className={styles.tabsContainer} sx={{ p: 1 }}>
        <Tabs value={tabIndex} onChange={handleTabChange}>
          <Tab label="Lots" />
          <Tab label="Participants" />
        </Tabs>
      </Paper>

      {tabIndex === 0 && (
        <Box sx={{ display: 'flex', gap: 3, mb: 1, px: 0.5, flexWrap: 'wrap' }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {(auction.bundles ?? []).filter(b => b.soldToId != null).length} sur {(auction.bundles ?? []).length} lots adjugés
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Total adjugé : {formatCurrency((auction.bundles ?? []).filter(b => b.soldToId != null).reduce((s, b) => s + (b.finalPrice || 0), 0))}
          </Typography>
        </Box>
      )}

      {tabIndex === 0 && (
        <TableContainer component={Paper} className={tableStyles.tableContainer} sx={{ marginTop: 0 }}>
          <Table>
            <TableHead className={tableStyles.tableHeader}>
              <TableRow>
                <TableCell className={tableStyles.tableHeaderCell}>N. lot</TableCell>
                <TableCell className={tableStyles.tableHeaderCell}>Descriptif</TableCell>
                <TableCell className={tableStyles.tableHeaderCell}>Prix d'adjudication</TableCell>
                <TableCell className={tableStyles.tableHeaderCell} align="right">Total avec frais</TableCell>
                <TableCell className={tableStyles.tableHeaderCell}>Acheteur</TableCell>
                <TableCell className={tableStyles.tableHeaderCell}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(auction.bundles ?? [])
                .map((b) => {
                  const isEditing = editingBundleId === b.id;
                  return (
                    <TableRow key={b.id} className={tableStyles.tableRow}>
                      <TableCell>
                        {isEditing ? (
                          <TextField
                            fullWidth
                            size="small"
                            value={editFields.number}
                            placeholder={String(b.id)}
                            onChange={(e) => setEditFields(prev => ({ ...prev, number: e.target.value }))}
                          />
                        ) : (
                          b.number ?? b.id
                        )}
                      </TableCell>
                      <TableCell>
                        {isEditing ? (
                          <TextField
                            fullWidth
                            size="small"
                            value={editFields.name}
                            placeholder={`Lot ${b.number ?? b.id}`}
                            onChange={(e) => setEditFields(prev => ({ ...prev, name: e.target.value }))}
                          />
                        ) : (
                          b.name || ''
                        )}
                      </TableCell>
                      <TableCell>
                        <TextField
                          type="number"
                          size="small"
                          placeholder={''}
                          value={bundlePrices[b.id] ?? b.finalPrice ?? b.startingPrice ?? ''}
                          onChange={(e) => handlePriceChange(b.id, e.target.value)}
                          onBlur={() => handlePriceBlur(b.id)}
                        />
                      </TableCell>
                      <TableCell align="right" className={tableStyles.numericCell}>
                        {(() => {
                          const priceNum = b.finalPrice ?? b.startingPrice;
                          if (!priceNum || Number.isNaN(priceNum)) return '';
                          return formatCurrency(computeBillTotals(priceNum, auction.managementFeeRate!).total);
                        })()}
                      </TableCell>
                      <TableCell>
                        <Autocomplete
                          options={auction.participants ?? []}
                          getOptionLabel={(opt) => {
                            if (!opt) return '';
                            const num = opt.localNumber ? String(opt.localNumber) : '';
                            return num ? `${num} - ${opt.client?.name}` : `${opt.client?.name}`;
                          }}
                          filterOptions={(options, state) => {
                            const input = state.inputValue.trim().toLowerCase();
                            if (!input) return options;
                            return options.filter((opt) => {
                              if (!opt) return false;
                              const nameMatch = opt.client?.name && opt.client.name.toLowerCase().includes(input);
                              const localNumStr = opt.localNumber != null ? String(opt.localNumber) : '';
                              const localMatch = localNumStr && localNumStr.toLowerCase().includes(input);
                              return nameMatch || localMatch;
                            });
                          }}
                          value={(auction.participants ?? []).find(p => p.client?.id === (b.soldToId || b.soldTo?.id)) || null}
                          onChange={(_, value) => handleBuyerSelect(b.id, value)}
                          renderInput={(params) => (
                            <TextField {...params} size="small" placeholder="Sélectionner un acheteur" />
                          )}
                          isOptionEqualToValue={(option, value) => option.client?.id === value.client?.id}
                          sx={{ minWidth: 200 }}
                          renderOption={(props, option) => (
                            <li {...props}>
                              <Box sx={{ display: 'inline-block', bgcolor: 'primary.main', color: '#fff', px: 1, py: '2px', borderRadius: 1, mr: 1, fontSize: '0.8rem' }}>
                                {option.localNumber || '-'}
                              </Box>
                              <span>{option.client?.name}</span>
                              {option.client?.email && <span style={{ color: 'text.secondary', marginLeft: 8 }}>({option.client.email})</span>}
                            </li>
                          )}
                        />
                        {(() => {
                          const buyerId = b.soldToId ?? b.soldTo?.id;
                          if (!buyerId) return null;
                          const buyer = (auction.participants ?? []).find(p => (p.clientId ?? p.client?.id) === buyerId);
                          if (!buyer || buyer.paid === null || buyer.paid === undefined) return null;
                          return <PaymentStatusChip bought paid={buyer.paid} />;
                        })()}
                      </TableCell>
                      <TableCell>
                        {isEditing ? (
                          <>
                            <Tooltip title="Enregistrer">
                              <IconButton size="small" aria-label="Enregistrer" onClick={() => saveEditingBundle(b)}>
                                <CheckIcon />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Annuler">
                              <IconButton size="small" aria-label="Annuler" onClick={() => cancelEditingBundle()}>
                                <CloseIcon />
                              </IconButton>
                            </Tooltip>
                          </>
                        ) : (
                          <>
                            <Tooltip title="Modifier">
                              <IconButton size="small" aria-label="Modifier le lot" onClick={() => startEditingBundle(b)}>
                                <EditIcon />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Supprimer">
                              <IconButton
                                size="small"
                                color="error"
                                aria-label="Supprimer le lot"
                                onClick={async () => {
                                  if (await confirm('Supprimer ce lot ?')) {
                                    await deleteBundle(b.id);
                                  }
                                }}
                              >
                                <DeleteIcon />
                              </IconButton>
                            </Tooltip>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}

              {/* Inline add row */}
              <TableRow>
                <TableCell>
                  <TextField
                    size="small"
                    placeholder={getNextBundleNumber()}
                    value={newBundleNumber}
                    onChange={(e) => setNewBundleNumber(e.target.value)}
                    onKeyDown={handleAddBundleOnEnter}
                  />
                </TableCell>
                <TableCell>
                  <TextField
                    size="small"
                    placeholder="Nouveau lot"
                    value={newBundleName}
                    onChange={(e) => setNewBundleName(e.target.value)}
                    onKeyDown={handleAddBundleOnEnter}
                    fullWidth
                  />
                </TableCell>
                <TableCell>
                  <TextField
                    size="small"
                    type="number"
                    placeholder=""
                    value={newBundleStartingPrice}
                    onChange={(e) => setNewBundleStartingPrice(Number(e.target.value))}
                    onKeyDown={handleAddBundleOnEnter}
                  />
                </TableCell>
                <TableCell />
                <TableCell />
                <TableCell>
                  <Tooltip title="Ajouter le lot">
                    <IconButton size="small" aria-label="Ajouter le lot" onClick={handleAddBundleInline} disabled={submitting || !newBundleName}>
                      <AddIcon />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {tabIndex === 1 && (
        <Paper sx={{ p: 2 }}>
          <Box sx={{ mb: 2 }}>
            <Typography variant="h6" sx={{ mb: 0.5 }}>Participants</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
              Clients inscrits à cette vente.
            </Typography>
            {/* Inline participant search/add form - Enter will add */}
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
              <Box sx={{ flex: 1 }}>
                <ParticipantForm
                  participantForm={participantForm}
                  handleFormChange={handleFormChange}
                  selectedParticipant={selectedParticipant}
                  availableParticipants={clients.filter(c => !(auction.participants ?? []).some(p => p.client?.id === c.id))}
                  handleParticipantSelect={handleParticipantSelect}
                  auctionParticipants={auction.participants}
                  onEnter={handleSubmitParticipant}
                  isNewParticipant={!selectedParticipant}
                />
              </Box>
              <Box sx={{ mt: 1 }}>
                <Button variant="contained" onClick={handleSubmitParticipant} disabled={submitting || !participantForm.client.name}>Ajouter</Button>
              </Box>
            </Box>
          </Box>

          <Box className={styles.filterBar}>
            <Button
              variant={filterNoBuys ? 'contained' : 'outlined'}
              size="small"
              color="primary"
              onClick={() => setFilterNoBuys(prev => !prev)}
              sx={{ borderRadius: '999px' }}
            >
              {filterNoBuys ? 'Afficher tous' : 'Acheteurs uniquement'}
            </Button>
          </Box>

          <TableContainer component={Paper} className={tableStyles.tableContainer} sx={{ marginTop: 0, boxShadow: 'none' }}>
            <Table>
              <TableHead className={tableStyles.tableHeader}>
                <TableRow>
                  <TableCell className={tableStyles.tableHeaderCell}>Numéro</TableCell>
                  <TableCell className={tableStyles.tableHeaderCell}>Nom</TableCell>
                  <TableCell className={tableStyles.tableHeaderCell}>Email</TableCell>
                  <TableCell className={tableStyles.tableHeaderCell}>Téléphone</TableCell>
                  <TableCell className={tableStyles.tableHeaderCell}>Facture</TableCell>
                  <TableCell className={tableStyles.tableHeaderCell}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {visibleParticipants.map((p) => (
                  <TableRow
                    key={p.client?.id}
                    hover
                    tabIndex={0}
                    sx={{ cursor: 'pointer', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-2px' } }}
                    onClick={() => navigate(`/auction/${auction.id}/participants/${p.client!.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/auction/${auction.id}/participants/${p.client!.id}`);
                      }
                    }}
                  >
                    <TableCell>{p.localNumber || '-'}</TableCell>
                    <TableCell>{p.client?.name}</TableCell>
                    <TableCell>{p.client?.email || '-'}</TableCell>
                    <TableCell>{p.client?.phone || '-'}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {hasPurchases(p.client?.id) ? <PaymentStatusChip bought paid={p.paid ?? 0} /> : <PaymentStatusChip bought={false} paid={0} />}
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Button size="small" onClick={() => navigate(`/auction/${auction.id}/participants/${p.client!.id}`)}>Voir</Button>
                      <Tooltip title="Retirer le participant">
                        <IconButton
                          size="small"
                          color="error"
                          aria-label="Retirer le participant"
                          onClick={async () => {
                            if (await confirm('Retirer ce participant de cette vente ?')) {
                              await deleteParticipant(auction.id, p.client!.id);
                            }
                          }}
                          sx={{ ml: 1 }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {visibleParticipants.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <EmptyState
                        compact
                        title={filterNoBuys ? 'Aucun acheteur pour le moment' : 'Aucun participant pour le moment'}
                      />
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Transfer dialog */}
      <Dialog open={transferDialogOpen} onClose={() => setTransferDialogOpen(false)} maxWidth="sm" fullWidth className={dialogStyles.modernDialog}>
        <DialogTitle className={dialogStyles.dialogTitle}>Dupliquer les participants</DialogTitle>
        <DialogContent className={dialogStyles.dialogContent}>
          <Typography sx={{ mb: 2 }}>Sélectionnez la vente de destination. Les participants existants seront remplacés.</Typography>
          <TextField
            select
            label="Vente de destination"
            fullWidth
            value={transferTargetId ?? ''}
            onChange={(e) => {
              const parsed = parseInt(e.target.value, 10);
              setTransferTargetId(Number.isFinite(parsed) ? parsed : null);
            }}
          >
            <MenuItem value="">-- Sélectionnez une vente --</MenuItem>
            {encheres.filter(a => a.id !== auction.id).map(a => (
              <MenuItem key={a.id} value={a.id}>{a.name} — {new Date(a.date).toLocaleDateString()}</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions className={dialogStyles.dialogActions}>
          <Button onClick={() => setTransferDialogOpen(false)}>Annuler</Button>
          <Button
            variant="contained"
            disabled={!transferTargetId || transfering || transferTargetId === auction.id}
            onClick={async () => {
              if (!transferTargetId) return;
              if (transferTargetId === auction.id) {
                notify('La vente de destination ne peut pas être la même que la vente source.', 'warning');
                return;
              }
              // Double-check the target exists
              const targetAuction = encheres.find(a => a.id === transferTargetId);
              if (!targetAuction) {
                notify('Vente de destination invalide.', 'error');
                return;
              }

              const ok = await confirm(`Les participants de la vente de destination (${targetAuction.name}) seront remplacés par ceux de la vente source. Continuer ?`);
              if (!ok) return;

              try {
                setTransfering(true);
                // One atomic backend call: the whole list is replaced in a single write
                const result = await apiService.transferParticipants(auction.id, transferTargetId);
                // Reload THIS sale: loadEncheres() would blank participants/bundles in context
                await loadSpecificEnchere(auction.id);
                notify(`${result.transferred} participant(s) transféré(s).`);
                setTransferDialogOpen(false);
              } catch (e) {
                console.error('Transfer failed', e);
                notify('Échec du transfert. Voir la console pour détails.', 'error');
              } finally {
                setTransfering(false);
              }
            }}
          >
            Dupliquer
          </Button>
        </DialogActions>
      </Dialog>

      <ClosingReportDialog
        enchere={auction}
        open={reportDialogOpen}
        onClose={() => setReportDialogOpen(false)}
      />
    </Box>
  );
};

export default AuctionDetail;
