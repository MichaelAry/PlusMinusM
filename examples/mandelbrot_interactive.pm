// Canonical Mandelbrot mathematics. Host prepends validated mb_* assignments.
// mb_mode=1: raster, mb_mode=2: orbit. Default: raster.
if (mb_mode < 1) {
    mb_mode = 1;
    mb_width = 480;
    mb_height = 360;
    mb_center_re = -0.5;
    mb_center_im = 0;
    mb_pixel_scale = 3.5 / mb_width;
    mb_max_iter = 64;
}
// One loop for both modes. Update real/imaginary parts from the old z.
// Return the first escape iteration, or zero if none was observed.
func mb_iterate(mbi_cr, mbi_ci, mbi_limit, mbi_record, mbi_samples) {
    // Exact interior tests for raster only; never skip orbit samples.
    if (mbi_record < 1) {
        mbi_dx = mbi_cr - 0.25;
        mbi_q = mbi_dx * mbi_dx + mbi_ci * mbi_ci;
        if (mbi_q * (mbi_q + mbi_dx) < 0.25 * mbi_ci * mbi_ci) { return 0; }
        mbi_dx = mbi_cr + 1;
        if (mbi_dx * mbi_dx + mbi_ci * mbi_ci < 0.0625) { return 0; }
    }
    mbi_zr = 0;
    mbi_zi = 0;
    mbi_i = 0;
    while (mbi_i < mbi_limit) {
        mbi_next_re = mbi_zr * mbi_zr - mbi_zi * mbi_zi + mbi_cr;
        mbi_zi = 2 * mbi_zr * mbi_zi + mbi_ci;
        mbi_zr = mbi_next_re;
        mbi_i = mbi_i + 1;
        mbi_modsq = mbi_zr * mbi_zr + mbi_zi * mbi_zi;
        mbi_escape = mbi_modsq > 4;
        if (mbi_record) {
            mbi_offset = 5 * mbi_i;
            mbi_samples[mbi_offset] = mbi_i;
            mbi_samples[mbi_offset + 1] = mbi_zr;
            mbi_samples[mbi_offset + 2] = mbi_zi;
            mbi_samples[mbi_offset + 3] = sqrt(mbi_modsq);
            mbi_samples[mbi_offset + 4] = mbi_escape;
        }
        if (mbi_escape) { return mbi_i; }
    }
    return 0;
}
if (mb_mode > 1) {
    // The zero-initialized first row represents z0.
    mb_orbit[5 * (mb_max_iter + 1)];
    mb_first_escape = mb_iterate(mb_selected_re, mb_selected_im, mb_max_iter, 1, mb_orbit);
    if (mb_first_escape > 0) { resize(mb_orbit, 5 * (mb_first_escape + 1)); }
    emit_series(5, mb_orbit);
} else {
    mb_pixels[mb_width * mb_height];
    mb_unused[0];
    mb_y = 0;
    while (mb_y < mb_height) {
        mb_ci = mb_center_im - (mb_y + 0.5 - mb_height / 2) * mb_pixel_scale;
        mb_x = 0;
        while (mb_x < mb_width) {
            mb_cr = mb_center_re + (mb_x + 0.5 - mb_width / 2) * mb_pixel_scale;
            mb_pixels[mb_y * mb_width + mb_x] = mb_iterate(mb_cr, mb_ci, mb_max_iter, 0, mb_unused);
            mb_x = mb_x + 1;
        }
        mb_y = mb_y + 1;
    }
    emit_frame(mb_width, mb_height, mb_pixels);
}
