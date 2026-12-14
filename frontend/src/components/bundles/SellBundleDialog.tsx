import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Grid,
  Autocomplete,
  InputAdornment
} from '@mui/material';
import dialogStyles from '../ModernDialog.module.css';

type SellParticipant = {
  id: number;
  name: string;
  local_number: number;
};

type SellFormData = {
  participantId: number | null;
  finalPrice: string;
};

type SellBundleDialogProps = {
  open: boolean;
  onClose: () => void;
  selectedBundle: { id: number; name?: string } | null;
  sellFormData: SellFormData;
  setSellFormData: (data: SellFormData) => void;
  handleSellSubmit: () => void;
  participants: SellParticipant[];
};

const SellBundleDialog = ({
  open,
  onClose,
  selectedBundle,
  sellFormData,
  setSellFormData,
  handleSellSubmit,
  participants
}: SellBundleDialogProps) => {
  return (
    <Dialog 
      open={open} 
      onClose={onClose} 
      maxWidth="sm" 
      fullWidth
      className={dialogStyles.modernDialog}
    >
      <DialogTitle className={dialogStyles.dialogTitle}>
        Vendre le lot #{selectedBundle?.id} - {selectedBundle?.name || 'Sans nom'}
      </DialogTitle>
      <DialogContent className={dialogStyles.dialogContent}>
        <Grid container spacing={3} sx={{ mt: 0.5 }}>
          <Grid sx={{xs: 12}} size={4}>
            <Autocomplete
              options={participants?.sort((a, b) => a.local_number - b.local_number) || []}
              getOptionLabel={(option) => `${option.name} (#${option.local_number})`}
              value={participants?.find(p => p.id === sellFormData.participantId) || null}
              onChange={(event, newValue) => {
                setSellFormData({
                  ...sellFormData, 
                  participantId: newValue ? newValue.id : null
                });
              }}
              renderOption={(props, option) => (
                <li {...props}>
                  <span style={{ marginRight: '8px', fontWeight: 'bold', color: '#3b82f6' }}>
                    #{option.local_number}
                  </span>
                  {option.name} 
                </li>
              )}
              renderInput={(params) => (
                <TextField 
                  {...params} 
                  label="Choississez l'acheteur" 
                  fullWidth 
                  className={dialogStyles.modernTextField}
                />
              )}
            />
          </Grid>
          <Grid sx={{xs: 12}}>
            <TextField
              fullWidth
              label="Prix de vente"
              type="number"
              value={sellFormData.finalPrice}
              onChange={(e) => setSellFormData({
                ...sellFormData, 
                finalPrice: e.target.value
              })}
              className={dialogStyles.modernTextField}
              slotProps={{
                htmlInput: { step: '0.01' },
                input: {
                  endAdornment: (<InputAdornment position='end'>€</InputAdornment>)
                }
              }}
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions className={dialogStyles.dialogActions}>
        <Button 
          onClick={onClose}
          className={dialogStyles.secondaryButton}
        >
          Annuler
        </Button>
        <Button 
          onClick={handleSellSubmit}
          variant="contained"
          disabled={!sellFormData.participantId || !sellFormData.finalPrice}
          className={dialogStyles.primaryButton}
        >
          💰 Enregistrer la vente
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SellBundleDialog;