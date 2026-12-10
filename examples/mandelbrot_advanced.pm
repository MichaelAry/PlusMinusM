// Advanced Mandelbrot rendering kernel. Host supplies bounded mba_* settings.
// Each sample produces 5 real numbers:
// first escape n (0 if unresolved), smooth n, log(distance in output pixels),
// minimum orbit-trap distance, detected/analytic period (0 unknown).
// Invalid distance sentinel = -1000000. All fields are computed by PlusMinus.
// Orbit traps exclude z0, which would otherwise make traps at the origin trivial.
if (mba_width < 1) {
    mba_width = 40;
    mba_height = 40;
    mba_center_re = -0.5;
    mba_center_im = 0;
    mba_scale = 3.5 / mba_width;
    mba_samples = 1;
    mba_limit = 64;
    mba_x = 0;
    mba_y = 0;
    mba_tw = 40;
    mba_th = 40;
    mba_trap_kind = 1;
    mba_trap_re = 0;
    mba_trap_im = 0;
    mba_trap_radius = 1;
}

func mba_hint(mah_cr, mah_ci) {
    mah_x = mah_cr - 0.25;
    mah_y2 = mah_ci * mah_ci;
    mah_q = mah_x * mah_x + mah_y2;
    if (mah_q * (mah_q + mah_x) + 0.00000000000001 < 0.25 * mah_y2) { return 1; }
    mah_x = mah_cr + 1;
    if (mah_x * mah_x + mah_y2 + 0.00000000000001 < 0.0625) { return 2; }
    return 0;
}

func mba_field(maf_cr, maf_ci, maf_limit, maf_scale, maf_kind, maf_tr, maf_ti, maf_radius, maf_out, maf_offset) {
    maf_r = 0;
    maf_i = 0;
    maf_r2 = 0;
    maf_i2 = 0;
    // d = dz/dc; actual d = (dr + i di) * scale_factor.
    // Keep mantissas bounded and log(scale_factor) separately, so a large
    // derivative does not overflow during a long bounded orbit.
    maf_dr = 0;
    maf_di = 0;
    maf_log_scale = 0;
    maf_inv_scale = 1;
    maf_high = 10000000000;
    maf_low = 0.0000000001;
    maf_log_high = log(maf_high);
    maf_n = 0;
    maf_escape = 0;
    maf_period = 0;
    maf_trap = 10000000000;
    maf_check_r = 0;
    maf_check_i = 0;
    maf_power = 1;
    maf_lam = 0;
    while (maf_n < maf_limit && (maf_escape < 1) && (maf_period < 1)) {
        // Update derivative with OLD z, then update z.
        maf_next_dr = 2 * (maf_r * maf_dr - maf_i * maf_di) + maf_inv_scale;
        maf_di = 2 * (maf_r * maf_di + maf_i * maf_dr);
        maf_dr = maf_next_dr;
        if (max(abs(maf_dr), abs(maf_di)) > maf_high) {
            maf_dr = maf_dr * maf_low;
            maf_di = maf_di * maf_low;
            maf_log_scale = maf_log_scale + maf_log_high;
            maf_inv_scale = maf_inv_scale * maf_low;
        }
        // Rescale downward if the mantissa shrinks and the exponent permits.
        if (maf_log_scale > maf_log_high * 0.5) {
            if (max(abs(maf_dr), abs(maf_di)) < maf_low) {
                maf_dr = maf_dr * maf_high;
                maf_di = maf_di * maf_high;
                maf_log_scale = maf_log_scale - maf_log_high;
                maf_inv_scale = exp(0 - maf_log_scale);
            }
        }
        maf_next = maf_r2 - maf_i2 + maf_cr;
        maf_i = 2 * maf_r * maf_i + maf_ci;
        maf_r = maf_next;
        maf_r2 = maf_r * maf_r;
        maf_i2 = maf_i * maf_i;
        maf_n = maf_n + 1;
        maf_dx = maf_r - maf_tr;
        maf_dy = maf_i - maf_ti;
        // kind 1 point, 2 circle, 3 cross. Distances are in z-plane units.
        if (maf_kind > 2) {
            maf_td = min(abs(maf_dx), abs(maf_dy));
        } else {
            maf_td = sqrt(maf_dx * maf_dx + maf_dy * maf_dy);
            if (maf_kind > 1) { maf_td = abs(maf_td - maf_radius); }
        }
        maf_trap = min(maf_trap, maf_td);
        if (maf_r2 + maf_i2 > 4) {
            maf_escape = maf_n;
        } else {
            maf_lam = maf_lam + 1;
            // Exact finite-machine Brent cycle, no epsilon-based shortcut.
            if (maf_r - maf_check_r) {} else {
                if (maf_i - maf_check_i) {} else { maf_period = maf_lam; }
            }
            if (maf_lam > maf_power - 1) {
                maf_check_r = maf_r;
                maf_check_i = maf_i;
                maf_power = maf_power * 2;
                maf_lam = 0;
            }
        }
    }
    maf_smooth = 0;
    maf_distance = -1000000;
    if (maf_escape > 0) {
        maf_log_z = 0.5 * log(maf_r2 + maf_i2);
        // First-escape smooth approximation, without post-escape iterations.
        maf_smooth = maf_escape + 1 - log(maf_log_z) / log(2);
        maf_d = hypot(maf_dr, maf_di);
        if (maf_d > 0) {
            // log(|z| log|z| / |dz/dc| / output_pixel_scale)
            maf_distance = maf_log_z + log(maf_log_z) - log(maf_d) - maf_log_scale - log(maf_scale);
        }
        maf_period = 0;
    } else {
        // Interior hints are not a test of all unresolved points.
        // Prefer known hyperbolic component period over a machine artifact.
        maf_hint = mba_hint(maf_cr, maf_ci);
        if (maf_hint > 0) { maf_period = maf_hint; }
    }
    maf_out[maf_offset] = maf_escape;
    maf_out[maf_offset + 1] = maf_smooth;
    maf_out[maf_offset + 2] = maf_distance;
    maf_out[maf_offset + 3] = maf_trap;
    maf_out[maf_offset + 4] = maf_period;
    return 0;
}

// Global subpixel lattice. Sample centers are in the output-pixel coordinate
// system; tile boundaries never shift the grid. The host groups s*s samples.
mba_fields[5 * mba_tw * mba_th];
mba_sy = 0;
while (mba_sy < mba_th) {
    mba_ci = mba_center_im - ((mba_y + mba_sy + 0.5) / mba_samples - mba_height / 2) * mba_scale;
    mba_sx = 0;
    while (mba_sx < mba_tw) {
        mba_cr = mba_center_re + ((mba_x + mba_sx + 0.5) / mba_samples - mba_width / 2) * mba_scale;
        mba_off = 5 * (mba_sy * mba_tw + mba_sx);
        mba_unused = mba_field(mba_cr, mba_ci, mba_limit, mba_scale, mba_trap_kind, mba_trap_re, mba_trap_im, mba_trap_radius, mba_fields, mba_off);
        mba_sx = mba_sx + 1;
    }
    mba_sy = mba_sy + 1;
}
emit_series(5, mba_fields);
