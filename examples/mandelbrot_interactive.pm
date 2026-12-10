// Canonical Mandelbrot mathematics, including exact-machine periodicity,
// analytic interior tests, cached squares and resumable rectangular tiles.
// Host supplies validated mb_* assignments. Modes: 1 frame, 2 orbit, 3 tile.
// Tile state stride 5: escape iteration, zr, zi, class, iterations THIS pass.
// Classes: 0 unresolved, 1 escaped, 2 analytic interior, 3 machine cycle.
// A finite iteration limit is NOT proof of membership.
if (mb_mode < 1) {
    mb_mode = 1;
    mb_width = 480;
    mb_height = 360;
    mb_center_re = -0.5;
    mb_center_im = 0;
    mb_pixel_scale = 3.5 / mb_width;
    mb_max_iter = 64;
}
if (mb_mode < 3) {
    // Preserve the standalone interface. Raster-only early exits are safe
    // for the finite escape-time map; the orbit must retain every sample.
    mb_analytic = 1;
    mb_periodic = 1;
}

// Exact equality of finite doubles using subtraction (language has no ==).
// This is an exact MACHINE recurrence check, not an epsilon-based test.
func mb_inside(mbi_cr, mbi_ci) {
    mbi_dx = mbi_cr - 0.25;
    mbi_y2 = mbi_ci * mbi_ci;
    mbi_q = mbi_dx * mbi_dx + mbi_y2;
    // Conservative margin to avoid classifying a rounded boundary point.
    if (mbi_q * (mbi_q + mbi_dx) + 0.00000000000001 < 0.25 * mbi_y2) { return 1; }
    mbi_dx = mbi_cr + 1;
    if (mbi_dx * mbi_dx + mbi_y2 + 0.00000000000001 < 0.0625) { return 1; }
    return 0;
}

// A raster pixel owns one row in the output state array. Prior rows are
// supplied only by the validated host cache for the same coordinate grid.
// Reset the Brent checkpoint on continuation: the escape count is unchanged,
// while the point at which a machine cycle is detected can differ.
func mb_pixel(mbp_cr, mbp_ci, mbp_limit, mbp_old_limit, mbp_previous, mbp_state, mbp_offset, mbp_analytic, mbp_periodic) {
    mbp_status = 0;
    mbp_escape = 0;
    mbp_zr = 0;
    mbp_zi = 0;
    mbp_n = 0;
    if (mbp_old_limit > 0) {
        mbp_status = mbp_previous[mbp_offset + 3];
        mbp_escape = mbp_previous[mbp_offset];
        mbp_zr = mbp_previous[mbp_offset + 1];
        mbp_zi = mbp_previous[mbp_offset + 2];
        mbp_n = mbp_old_limit;
    } else {
        if (mbp_analytic) {
            if (mb_inside(mbp_cr, mbp_ci)) { mbp_status = 2; }
        }
    }
    mbp_start = mbp_n;
    if (mbp_status < 1) {
        mbp_r2 = mbp_zr * mbp_zr;
        mbp_i2 = mbp_zi * mbp_zi;
        mbp_check_r = mbp_zr;
        mbp_check_i = mbp_zi;
        mbp_power = 1;
        mbp_lam = 0;
        while (mbp_n < mbp_limit && mbp_status < 1) {
            mbp_next = mbp_r2 - mbp_i2 + mbp_cr;
            mbp_zi = 2 * mbp_zr * mbp_zi + mbp_ci;
            mbp_zr = mbp_next;
            mbp_r2 = mbp_zr * mbp_zr;
            mbp_i2 = mbp_zi * mbp_zi;
            mbp_n = mbp_n + 1;
            if (mbp_r2 + mbp_i2 > 4) {
                mbp_status = 1;
                mbp_escape = mbp_n;
            } else {
                if (mbp_periodic) {
                    mbp_lam = mbp_lam + 1;
                    // Brent's exponentially spaced checkpoints. Subtraction
                    // truthiness tests equality without an epsilon.
                    if (mbp_zr - mbp_check_r) {} else {
                        if (mbp_zi - mbp_check_i) {} else { mbp_status = 3; }
                    }
                    if (mbp_lam > mbp_power - 1) {
                        mbp_check_r = mbp_zr;
                        mbp_check_i = mbp_zi;
                        mbp_power = mbp_power * 2;
                        mbp_lam = 0;
                    }
                }
            }
        }
    }
    mbp_state[mbp_offset] = mbp_escape;
    mbp_state[mbp_offset + 1] = mbp_zr;
    mbp_state[mbp_offset + 2] = mbp_zi;
    mbp_state[mbp_offset + 3] = mbp_status;
    mbp_state[mbp_offset + 4] = mbp_n - mbp_start;
    return mbp_escape;
}

// Orbit mode is deliberately independent of raster early exits.
func mb_orbit_iterate(mbo_cr, mbo_ci, mbo_limit, mbo_samples) {
    mbo_zr = 0;
    mbo_zi = 0;
    mbo_r2 = 0;
    mbo_i2 = 0;
    mbo_i = 0;
    while (mbo_i < mbo_limit) {
        mbo_next = mbo_r2 - mbo_i2 + mbo_cr;
        mbo_zi = 2 * mbo_zr * mbo_zi + mbo_ci;
        mbo_zr = mbo_next;
        mbo_r2 = mbo_zr * mbo_zr;
        mbo_i2 = mbo_zi * mbo_zi;
        mbo_i = mbo_i + 1;
        mbo_modsq = mbo_r2 + mbo_i2;
        mbo_escape = mbo_modsq > 4;
        mbo_offset = 5 * mbo_i;
        mbo_samples[mbo_offset] = mbo_i;
        mbo_samples[mbo_offset + 1] = mbo_zr;
        mbo_samples[mbo_offset + 2] = mbo_zi;
        mbo_samples[mbo_offset + 3] = sqrt(mbo_modsq);
        mbo_samples[mbo_offset + 4] = mbo_escape;
        if (mbo_escape) { return mbo_i; }
    }
    return 0;
}

if (mb_mode > 2) {
    // Use GLOBAL pixel indices, not a rounded tile center: seams are exact.
    // Tile size <= 40x40 => <=8000 finite series values (existing cap 8192).
    mb_tile_state[5 * mb_tile_width * mb_tile_height];
    if (mb_previous_limit < 1) { mb_previous[0]; }
    mb_ty = 0;
    while (mb_ty < mb_tile_height) {
        mb_ci = mb_center_im - (mb_tile_y + mb_ty + 0.5 - mb_height / 2) * mb_pixel_scale;
        mb_tx = 0;
        while (mb_tx < mb_tile_width) {
            mb_cr = mb_center_re + (mb_tile_x + mb_tx + 0.5 - mb_width / 2) * mb_pixel_scale;
            mb_offset = 5 * (mb_ty * mb_tile_width + mb_tx);
            mb_ignore = mb_pixel(mb_cr, mb_ci, mb_max_iter, mb_previous_limit, mb_previous, mb_tile_state, mb_offset, mb_analytic, mb_periodic);
            mb_tx = mb_tx + 1;
        }
        mb_ty = mb_ty + 1;
    }
    emit_series(5, mb_tile_state);
} else {
    if (mb_mode > 1) {
        mb_orbit[5 * (mb_max_iter + 1)];
        mb_first_escape = mb_orbit_iterate(mb_selected_re, mb_selected_im, mb_max_iter, mb_orbit);
        if (mb_first_escape > 0) { resize(mb_orbit, 5 * (mb_first_escape + 1)); }
        emit_series(5, mb_orbit);
    } else {
        // Compatibility: the original full-frame standalone protocol.
        mb_pixels[mb_width * mb_height];
        mb_previous[0];
        mb_single[5];
        mb_y = 0;
        while (mb_y < mb_height) {
            mb_ci = mb_center_im - (mb_y + 0.5 - mb_height / 2) * mb_pixel_scale;
            mb_x = 0;
            while (mb_x < mb_width) {
                mb_cr = mb_center_re + (mb_x + 0.5 - mb_width / 2) * mb_pixel_scale;
                mb_pixels[mb_y * mb_width + mb_x] = mb_pixel(mb_cr, mb_ci, mb_max_iter, 0, mb_previous, mb_single, 0, mb_analytic, mb_periodic);
                mb_x = mb_x + 1;
            }
            mb_y = mb_y + 1;
        }
        emit_frame(mb_width, mb_height, mb_pixels);
    }
}
