import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

export type SoundEffects = {
  playCorrect: () => void;
  playIncorrect: () => void;
  playFinish: () => void;
  dispose: () => void;
};

const CORRECT_SOUND = require('../../assets/audio/correct.wav');
const INCORRECT_SOUND = require('../../assets/audio/incorrect.wav');
const FINISH_SOUND = require('../../assets/audio/finish.wav');

export function createSoundEffects(): SoundEffects {
  const correctPlayer = createAudioPlayer(CORRECT_SOUND);
  const incorrectPlayer = createAudioPlayer(INCORRECT_SOUND);
  const finishPlayer = createAudioPlayer(FINISH_SOUND);

  correctPlayer.volume = 0.45;
  incorrectPlayer.volume = 0.65;
  finishPlayer.volume = 0.55;

  let disposed = false;

  const configureAudio = async () => {
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: 'mixWithOthers',
        shouldPlayInBackground: false,
      });
    } catch (error) {
      console.warn('No se pudo configurar el modo de audio:', error);
    }
  };

  // Configura la sesión de audio nada más crear los reproductores
  void configureAudio();

  const triggerPlayer = async (player: typeof correctPlayer) => {
    if (disposed) return;

    try {
      player.pause();
      await player.seekTo(0);
      if (disposed) return;
      player.play();
    } catch (error) {
      // Reintento directo por si el reproductor aún estaba inicializándose
      if (!disposed) {
        try {
          player.play();
        } catch (retryError) {
          console.warn('Error al reproducir efecto de sonido:', retryError);
        }
      }
      console.warn('Aviso al rebobinar efecto de sonido:', error);
    }
  };

  return {
    playCorrect: () => {
      void triggerPlayer(correctPlayer);
    },
    playIncorrect: () => {
      void triggerPlayer(incorrectPlayer);
    },
    playFinish: () => {
      void triggerPlayer(finishPlayer);
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      try {
        correctPlayer.pause();
        incorrectPlayer.pause();
        finishPlayer.pause();
        correctPlayer.remove();
        incorrectPlayer.remove();
        finishPlayer.remove();
      } catch (error) {
        console.warn('Error al liberar reproductores de audio:', error);
      }
    },
  };
}