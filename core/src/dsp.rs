//! Sub-microsecond slider conditioning & response curve shaping.
//!
//! Designed specifically for zero-latency feel:
//! - Minimal or zero lag smoothing (by default we trust MCU hardware oversampling + deadband)
//! - End-stop calibration trim (`min_trim`..`max_trim`) so physical slide pots reliably snap to 0% and 100%
//! - Perceptual audio curves (Linear, Logarithmic, Smooth Exponential)

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ResponseCurve {
    /// Direct 1:1 voltage to Windows linear volume scalar.
    Linear,
    /// Perceptual audio fader curve (~x^2.0) — fine control at low volumes, natural loudness feel.
    Logarithmic,
    /// Subtle studio taper (~x^1.45) — balanced between linear and steep log.
    StudioTaper,
}

impl Default for ResponseCurve {
    fn default() -> Self {
        Self::StudioTaper
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct SliderDspConfig {
    pub curve: ResponseCurve,
    pub inverted: bool,
    /// Physical lower trim (0.0..0.25) snapped cleanly to 0.0
    pub min_trim: f32,
    /// Physical upper trim (0.75..1.0) snapped cleanly to 1.0
    pub max_trim: f32,
    /// Minimum normalized delta required to emit a new volume write (e.g., 0.002 = 0.2%)
    pub deadband: f32,
    /// Optional host-side EMA alpha in (0.0..=1.0]. 1.0 = ZERO smoothing lag (instant).
    pub smoothing_alpha: f32,
}

impl Default for SliderDspConfig {
    fn default() -> Self {
        Self {
            curve: ResponseCurve::StudioTaper,
            inverted: false,
            min_trim: 0.015,
            max_trim: 0.985,
            deadband: 0.0025,
            smoothing_alpha: 1.0, // Instant by default for lowest latency
        }
    }
}

/// Stateful per-slider zero-allocation DSP filter.
#[derive(Debug, Clone, Copy, Default)]
pub struct SliderFilter {
    initialized: bool,
    ema_state: f32,
    last_emitted: f32,
}

impl SliderFilter {
    pub fn reset(&mut self) {
        self.initialized = false;
    }

    /// Process raw normalized reading `raw_01` (0.0..=1.0).
    /// Returns `Some(volume_01)` only if the value moved past the deadband (or hit an exact endpoint 0.0/1.0).
    #[inline]
    pub fn process(&mut self, raw_01: f32, cfg: &SliderDspConfig) -> Option<f32> {
        let mut x = raw_01.clamp(0.0, 1.0);
        if cfg.inverted {
            x = 1.0 - x;
        }

        // Apply physical end-stop trim so noisy slide pots always hit exact 0% and 100%
        let lo = cfg.min_trim.clamp(0.0, 0.45);
        let hi = cfg.max_trim.clamp(0.55, 1.0);
        let trimmed = if x <= lo {
            0.0
        } else if x >= hi {
            1.0
        } else {
            (x - lo) / (hi - lo)
        };

        // Optional host-side EMA (alpha = 1.0 bypasses smoothing completely for zero latency)
        let alpha = cfg.smoothing_alpha.clamp(0.05, 1.0);
        let smoothed = if !self.initialized || alpha >= 0.999 {
            self.ema_state = trimmed;
            trimmed
        } else {
            self.ema_state = self.ema_state + alpha * (trimmed - self.ema_state);
            // Snap cleanly at extremes so EMA never lingers at 0.003 or 0.997
            if trimmed == 0.0 && self.ema_state < 0.004 {
                self.ema_state = 0.0;
            } else if trimmed == 1.0 && self.ema_state > 0.996 {
                self.ema_state = 1.0;
            }
            self.ema_state
        };

        // Shape through response curve
        let shaped = apply_curve(smoothed, cfg.curve);

        if !self.initialized {
            self.initialized = true;
            self.last_emitted = shaped;
            return Some(shaped);
        }

        // Always emit immediately if hitting exact 0.0 or 1.0 and we weren't already there
        let hit_endpoint = (shaped == 0.0 && self.last_emitted != 0.0)
            || (shaped == 1.0 && self.last_emitted != 1.0);

        if hit_endpoint || (shaped - self.last_emitted).abs() >= cfg.deadband {
            self.last_emitted = shaped;
            Some(shaped)
        } else {
            None
        }
    }

    #[inline]
    pub fn last_value(&self) -> f32 {
        self.last_emitted
    }
}

#[inline]
pub fn apply_curve(x: f32, curve: ResponseCurve) -> f32 {
    let x = x.clamp(0.0, 1.0);
    match curve {
        ResponseCurve::Linear => x,
        ResponseCurve::Logarithmic => x * x,
        ResponseCurve::StudioTaper => x.powf(1.45),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn snaps_cleanly_to_endpoints() {
        let mut filter = SliderFilter::default();
        let cfg = SliderDspConfig {
            curve: ResponseCurve::Linear,
            min_trim: 0.02,
            max_trim: 0.98,
            deadband: 0.005,
            smoothing_alpha: 1.0,
            inverted: false,
        };
        assert_eq!(filter.process(0.01, &cfg), Some(0.0));
        assert_eq!(filter.process(0.012, &cfg), None); // inside deadband
        assert_eq!(filter.process(0.99, &cfg), Some(1.0));
    }

    #[test]
    fn inverted_fader_works() {
        let mut filter = SliderFilter::default();
        let cfg = SliderDspConfig {
            curve: ResponseCurve::Linear,
            inverted: true,
            min_trim: 0.0,
            max_trim: 1.0,
            deadband: 0.001,
            smoothing_alpha: 1.0,
        };
        assert!((filter.process(0.25, &cfg).unwrap() - 0.75).abs() < 1e-5);
    }
}
