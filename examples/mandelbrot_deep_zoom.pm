// Deep zoom arithmetic, base 10000, sign + little-endian magnitude.
// dg_f fractional limbs, one integer limb. All digit operations are exact
// binary64 integers; products are normalized before dropping low limbs.
// Decimal input is decoded by the host, not rounded through binary64.
// dg_mode: 1 shared reference, 2 tile, 3 arithmetic smoke.
// Result: escape count, method (0 perturbation,1 fallback,2 direct,3 uncertain),
// direct/perturbation steps, series skips, BLA skips, log10 error estimate.
if (dg_f<1) {
    dg_f=8; dg_mode=1; dg_limit=64;
    dg_center_r=[-1,0,0,0,0,0,0,0,7500,0];
    dg_center_i=[1,0,0,0,0,0,0,0,1000,0];
}
dg_b = 10000;
dg_l = dg_f+1;
dg_q = 1;
dg_j = 0;
// Extended direct arithmetic uses integer limbs for q and its error envelope.
if (dg_f<33) { while (dg_j < dg_f) { dg_q = dg_q/dg_b; dg_j=dg_j+1; } }
else { dg_q=0; }

func dg_zero() { dz_a[dg_l+1]; return dz_a; }
func dg_copy(dc_a) {
    dc_o[dg_l+1]; dc_i=0;
    while (dc_i<dg_l+1) { dc_o[dc_i]=dc_a[dc_i]; dc_i=dc_i+1; }
    return dc_o;
}
func dg_cmpmag(dm_a,dm_b) {
    dm_i=dg_l;
    while (dm_i>0) {
        if (dm_a[dm_i]>dm_b[dm_i]) { return 1; }
        if (dm_a[dm_i]<dm_b[dm_i]) { return 0-1; }
        dm_i=dm_i-1;
    }
    return 0;
}
func dg_add(da_a,da_b,da_sign) {
    da_o[dg_l+1]; da_o[0]=1;
    da_sb=da_b[0]*da_sign;
    if (da_a[0]-da_sb) {
        da_cmp=dg_cmpmag(da_a,da_b);
        if (da_cmp) {
            da_left=da_a; da_right=da_b; da_o[0]=da_a[0];
            if (da_cmp<0) { da_left=da_b; da_right=da_a; da_o[0]=da_sb; }
            da_borrow=0; da_i=1;
            while (da_i<dg_l+1) {
                da_v=da_left[da_i]-da_right[da_i]-da_borrow; da_borrow=0;
                if (da_v<0) { da_v=da_v+dg_b; da_borrow=1; }
                da_o[da_i]=da_v; da_i=da_i+1;
            }
        }
    } else {
        da_o[0]=da_a[0]; da_c=0; da_i=1;
        while (da_i<dg_l+1) {
            da_v=da_a[da_i]+da_b[da_i]+da_c;
            da_c=floor(da_v/dg_b); da_o[da_i]=da_v-da_c*dg_b;
            da_i=da_i+1;
        }
    }
    return da_o;
}
func dg_mul(dx_a,dx_b) {
    dx_tmp[2*dg_l+1]; dx_o[dg_l+1];
    dx_o[0]=dx_a[0]*dx_b[0];
    dx_i=1;
    while (dx_i<dg_l+1) {
        if (dx_a[dx_i]) {
            dx_j=1; dx_c=0;
            while (dx_j<dg_l+1) {
                dx_k=dx_i+dx_j-1;
                dx_v=dx_tmp[dx_k]+dx_a[dx_i]*dx_b[dx_j]+dx_c;
                dx_c=floor(dx_v/dg_b); dx_tmp[dx_k]=dx_v-dx_c*dg_b;
                dx_j=dx_j+1;
            }
            dx_tmp[dx_i+dg_l]=dx_c;
        }
        dx_i=dx_i+1;
    }
    dx_i=1;
    while (dx_i<dg_l+1) { dx_o[dx_i]=dx_tmp[dx_i+dg_f]; dx_i=dx_i+1; }
    return dx_o;
}
// Multiply by bounded integer, then divide by two. Truncation <= dg_q.
func dg_offset(do_a,do_n) {
    do_o[dg_l+1]; do_o[0]=1;
    if (do_n<0) { do_o[0]=0-1; }
    do_n=abs(do_n); do_c=0; do_i=1;
    while (do_i<dg_l+1) {
        do_v=do_a[do_i]*do_n+do_c; do_c=floor(do_v/dg_b);
        do_o[do_i]=do_v-do_c*dg_b; do_i=do_i+1;
    }
    do_i=dg_l; do_c=0;
    while (do_i>0) {
        do_v=do_o[do_i]+do_c*dg_b; do_k=floor(do_v/2);
        do_o[do_i]=do_k; do_c=do_v-2*do_k; do_i=do_i-1;
    }
    return do_o;
}
func dg_real(dr_a) {
    dr_v=0; dr_i=1;
    while (dr_i<dg_l+1) { dr_v=dr_v/dg_b+dr_a[dr_i]; dr_i=dr_i+1; }
    return dr_v*dr_a[0];
}
// Rounding-error estimate for the fixed point recurrence. The guard factor
// is deliberately conservative, but not a certified interval computation.
func dg_error(de_e,de_m) { return min(1000000,(2*de_m+de_e)*de_e+16*dg_q); }

// Fixed-point reference or direct pixel. Reference records the actual stored
// orbit converted to double, plus accumulated fixed-point error. Stops at the
// first computed escape or numerically ambiguous threshold.
func dg_orbit(df_cr,df_ci,df_limit,df_ref,df_record,df_out,df_off) {
    df_r=dg_zero(); df_i=dg_zero(); df_r[0]=1; df_i[0]=1;
    df_r2=dg_zero(); df_i2=dg_zero(); df_r2[0]=1; df_i2[0]=1;
    df_four=dg_zero(); df_four[0]=1; df_four[dg_l]=4;
    df_n=0; df_e=2*dg_q; df_m=0; df_done=0; df_escape=0; df_amb=0;
    // Extended direct mode keeps the error envelope in fixed point too.
    // Never use a binary64 gap or q to decide an extended escape.
    df_bound=dg_zero(); df_bound[0]=1; df_bound[1]=2;
    df_q16=dg_zero(); df_q16[0]=1; df_q16[1]=16;
    df_q8=dg_zero(); df_q8[0]=1; df_q8[1]=8;
    df_log=log10(2)-4*dg_f;
    if (df_record) { df_ref[0]=0; df_ref[1]=0; df_ref[2]=0; df_ref[3]=0; }
    while (df_n<df_limit && df_done<1) {
        df_cross=dg_mul(df_r,df_i);
        df_nr=dg_add(dg_add(df_r2,df_i2,0-1),df_cr,1);
        df_ni=dg_add(dg_add(df_cross,df_cross,1),df_ci,1);
        df_e=dg_error(df_e,df_m);
        df_r=df_nr; df_i=df_ni;
        df_r2=dg_mul(df_r,df_r); df_i2=dg_mul(df_i,df_i);
        df_n=df_n+1;
        if (dg_f<33) { df_re=dg_real(df_r); df_im=dg_real(df_i); df_m=hypot(df_re,df_im); }
        // Compare the squared norm in fixed-point before converting the
        // small difference, avoiding loss of significance near radius two.
        df_diff=dg_add(dg_add(df_r2,df_i2,1),df_four,0-1);
        if (dg_f<33) { df_gap=dg_real(df_diff); df_margin=(2*df_m+df_e)*df_e+8*dg_q; }
        if (df_record) {
            df_ref[4*df_n]=df_n; df_ref[4*df_n+1]=df_re; df_ref[4*df_n+2]=df_im;
            df_ref[4*df_n+3]=df_e;
        }
        // Exactly represented computed modulus can equal 2. At this boundary
        // use the conservative uncertain status rather than invent a decision.
        if (dg_f>32) {
            // Before the first escape, |z| <= 2 up to the accepted small error.
            // E' <= 8E+16q; the first-escape squared-norm gap has error
            // <=32E'+8q (|z'| < 10 in the supported coordinate domain).
            df_bound=dg_add(dg_offset(df_bound,16),df_q16,1);
            df_guard=dg_add(dg_offset(df_bound,64),df_q8,1);
            df_h=dg_l;
            while (df_h>1 && df_bound[df_h]<1) { df_h=df_h-1; }
            // One extra leading-limb unit bounds all discarded low limbs.
            df_log=log10(df_bound[df_h]+1)+4*(df_h-1-dg_f);
            if (dg_cmpmag(df_diff,df_guard)<1 || df_log>0-6) { df_amb=1; df_done=1; }
            else { if (df_diff[0]>0) { df_escape=df_n; df_done=1; } }
        } else {
            if (abs(df_gap)<df_margin) { df_amb=1; df_done=1; }
            else { if (df_gap>0) { df_escape=df_n; df_done=1; } }
            if (df_e>0.000001) { df_amb=1; df_done=1; }
        }
    }
    if (df_record) { return df_n+1; }
    df_out[df_off]=df_escape; df_out[df_off+1]=2;
    if (df_amb) { df_out[df_off]=0; df_out[df_off+1]=3; }
    df_out[df_off+2]=df_n; df_out[df_off+3]=0; df_out[df_off+4]=0;
    if (dg_f>32) { df_out[df_off+5]=df_log; }
    else { df_out[df_off+5]=log10(max(dg_q,df_e)); }
    return 0;
}

// At each possible prefix length <=16, compute Taylor a,b (delta=a*dc+b*dc²)
// with a'=2Za+1, b'=2Zb+a². The per-pixel prefix below tests the entire
// intermediate envelope and the omitted cubic remainder before accepting.
func dg_series(ds_ref,ds_count,ds_coeff) {
    ds_ar=0; ds_ai=0; ds_br=0; ds_bi=0; ds_n=0;
    while (ds_n<min(16,ds_count-1)) {
        ds_r=ds_ref[4*ds_n+1]; ds_i=ds_ref[4*ds_n+2];
        ds_nb=2*(ds_r*ds_br-ds_i*ds_bi)+ds_ar*ds_ar-ds_ai*ds_ai;
        ds_bi=2*(ds_r*ds_bi+ds_i*ds_br)+2*ds_ar*ds_ai; ds_br=ds_nb;
        ds_na=2*(ds_r*ds_ar-ds_i*ds_ai)+1;
        ds_ai=2*(ds_r*ds_ai+ds_i*ds_ar); ds_ar=ds_na;
        ds_n=ds_n+1;
        ds_coeff[4*ds_n]=ds_ar; ds_coeff[4*ds_n+1]=ds_ai;
        ds_coeff[4*ds_n+2]=ds_br; ds_coeff[4*ds_n+3]=ds_bi;
    }
    return 0;
}
// Choose a prefix ONCE for the entire viewport using the worst |dc|.
// Per-pixel evaluation then costs just one quadratic polynomial.
func dg_series_start(dp_ref,dp_count,dp_coeff,dp_c,dp_limit,dp_o) {
    dp_c2=dp_c*dp_c; dp_n=0; dp_error=2*dg_q; dp_good=1;
    while (dp_n<min(16,min(dp_limit,dp_count-1)) && dp_good) {
        dp_z=hypot(dp_ref[4*dp_n+1],dp_ref[4*dp_n+2]);
        dp_referr=dp_ref[4*dp_n+3]+0.00000000000002*max(1,dp_z);
        dp_a=hypot(dp_coeff[4*dp_n],dp_coeff[4*dp_n+1])*dp_c;
        dp_b=hypot(dp_coeff[4*dp_n+2],dp_coeff[4*dp_n+3])*dp_c2;
        dp_next_e=(2*dp_z+2*(dp_a+dp_b)+dp_error)*dp_error+2*dp_a*dp_b+dp_b*dp_b+
            2*dp_referr*(dp_a+dp_b)+16*dg_q+0.00000000000002*(dp_a+dp_b+dp_c);
        dp_k=dp_n+1;
        dp_bound=hypot(dp_ref[4*dp_k+1],dp_ref[4*dp_k+2])+
            hypot(dp_coeff[4*dp_k],dp_coeff[4*dp_k+1])*dp_c+
            hypot(dp_coeff[4*dp_k+2],dp_coeff[4*dp_k+3])*dp_c2+
            dp_next_e+dp_ref[4*dp_k+3]+0.00000000000002;
        if (dp_bound<2 && dp_next_e<0.0000000001) {
            dp_error=dp_next_e; dp_n=dp_k;
        } else { dp_good=0; }
    }
    dp_o[0]=dp_n; dp_o[1]=dp_error;
    return 0;
}

// Two-step BLA: A=4*Z1*Z0, B=2*Z1+1. A nonlinear remainder
// bound and both intermediate escape envelopes must pass, otherwise take
// the exact perturbation recurrence. No skipped threshold crossings.
func dg_bla(db_ref,db_count,db_table) {
    db_n=0;
    while (db_n<db_count-2) {
        db_r=db_ref[4*db_n+1]; db_i=db_ref[4*db_n+2];
        db_s=db_ref[4*(db_n+1)+1]; db_t=db_ref[4*(db_n+1)+2];
        db_table[4*db_n]=4*(db_s*db_r-db_t*db_i);
        db_table[4*db_n+1]=4*(db_s*db_i+db_t*db_r);
        db_table[4*db_n+2]=2*db_s+1; db_table[4*db_n+3]=2*db_t;
        db_n=db_n+1;
    }
    return 0;
}
func dg_fast(dg_cr,dg_ci,dg_dc_r,dg_dc_i,dg_ref,dg_count,dg_coeff,dg_table,dg_out,dg_off) {
    dg_n=0; dg_r=0; dg_i=0; dg_e=2*dg_q;
    dg_c=hypot(dg_dc_r,dg_dc_i); dg_ss=0; dg_bs=0; dg_steps=0; dg_esc=0; dg_fail=0;
    if (dg_series_on) {
        dg_n=dg_prefix[0]; dg_e=dg_prefix[1]; dg_ss=dg_n;
        dg_ar=dg_coeff[4*dg_n]; dg_ai=dg_coeff[4*dg_n+1];
        dg_br=dg_coeff[4*dg_n+2]; dg_bi=dg_coeff[4*dg_n+3];
        dg_c2r=dg_dc_r*dg_dc_r-dg_dc_i*dg_dc_i; dg_c2i=2*dg_dc_r*dg_dc_i;
        dg_r=dg_ar*dg_dc_r-dg_ai*dg_dc_i+dg_br*dg_c2r-dg_bi*dg_c2i;
        dg_i=dg_ar*dg_dc_i+dg_ai*dg_dc_r+dg_br*dg_c2i+dg_bi*dg_c2r;
    }
    while (dg_n<dg_limit && dg_esc<1 && dg_fail<1) {
        if (dg_n>dg_count-2) { dg_fail=1; }
        else {
            dg_zr=dg_ref[4*dg_n+1]; dg_zi=dg_ref[4*dg_n+2]; dg_z=hypot(dg_zr,dg_zi);
            dg_m=hypot(dg_r,dg_i); dg_re=dg_ref[4*dg_n+3]+0.00000000000002*max(1,dg_z);
            dg_used=0;
            if (dg_bla_on && dg_n<dg_count-2 && dg_n<dg_limit-1) {
                dg_z1=hypot(dg_ref[4*(dg_n+1)+1],dg_ref[4*(dg_n+1)+2]);
                dg_z2=hypot(dg_ref[4*(dg_n+2)+1],dg_ref[4*(dg_n+2)+2]);
                dg_input=dg_m+dg_e;
                dg_mid=2*dg_z*dg_input+dg_c+dg_input*dg_input+2*dg_re*dg_input+16*dg_q;
                dg_re1=dg_ref[4*(dg_n+1)+3]+0.00000000000002*max(1,dg_z1);
                dg_ar=dg_table[4*dg_n]; dg_ai=dg_table[4*dg_n+1];
                dg_br=dg_table[4*dg_n+2]; dg_bi=dg_table[4*dg_n+3];
                dg_nr=dg_ar*dg_r-dg_ai*dg_i+dg_br*dg_dc_r-dg_bi*dg_dc_i;
                dg_ni=dg_ar*dg_i+dg_ai*dg_r+dg_br*dg_dc_i+dg_bi*dg_dc_r;
                dg_err1=2*dg_z*dg_e+dg_input*dg_input+2*dg_re*dg_input+16*dg_q+
                    0.00000000000002*(dg_z*dg_input+dg_c);
                dg_err2=2*dg_z1*dg_err1+dg_mid*dg_mid+2*dg_re1*dg_mid+16*dg_q+
                    0.00000000000004*(hypot(dg_nr,dg_ni)+dg_c+dg_mid*dg_z1);
                if (dg_z1+dg_mid+dg_ref[4*(dg_n+1)+3]+0.00000000000002<2 &&
                    dg_z2+hypot(dg_nr,dg_ni)+dg_err2+dg_ref[4*(dg_n+2)+3]+0.00000000000002<2 &&
                    dg_err2<0.0000000001) {
                    dg_n=dg_n+2; dg_r=dg_nr; dg_i=dg_ni; dg_e=dg_err2;
                    dg_bs=dg_bs+2; dg_used=1;
                }
            }
            if (dg_used<1) {
                dg_nr=2*(dg_zr*dg_r-dg_zi*dg_i)+dg_r*dg_r-dg_i*dg_i+dg_dc_r;
                dg_ni=2*(dg_zr*dg_i+dg_zi*dg_r)+2*dg_r*dg_i+dg_dc_i;
                dg_e=(2*dg_z+2*dg_m+dg_e)*dg_e+2*dg_re*dg_m+16*dg_q+
                    0.00000000000004*(dg_z*dg_m+dg_m*dg_m+dg_c);
                dg_r=dg_nr; dg_i=dg_ni; dg_n=dg_n+1; dg_steps=dg_steps+1;
                dg_actual=hypot(dg_ref[4*dg_n+1]+dg_r,dg_ref[4*dg_n+2]+dg_i);
                dg_margin=dg_e+dg_ref[4*dg_n+3]+0.00000000000004*max(1,dg_actual);
                if (abs(dg_actual-2)<dg_margin) { dg_fail=1; }
                if (dg_margin>0.000001) { dg_fail=1; }
                if (dg_fail<1 && dg_actual>2) { dg_esc=dg_n; }
            }
        }
    }
    if (dg_fail) {
        dg_unused=dg_orbit(dg_cr,dg_ci,dg_limit,dg_ref,0,dg_out,dg_off);
        if (dg_out[dg_off+1]<3) { dg_out[dg_off+1]=1; }
        dg_out[dg_off+2]=dg_out[dg_off+2]+dg_steps;
        dg_out[dg_off+3]=dg_ss; dg_out[dg_off+4]=dg_bs;
    } else {
        dg_out[dg_off]=dg_esc; dg_out[dg_off+1]=0; dg_out[dg_off+2]=dg_steps;
        dg_out[dg_off+3]=dg_ss; dg_out[dg_off+4]=dg_bs;
        dg_out[dg_off+5]=log10(max(dg_q,dg_e+dg_ref[4*dg_n+3]));
    }
    return 0;
}

if (dg_mode<2) {
    dg_ref[4*(dg_limit+1)]; dg_dummy[6];
    dg_count=dg_orbit(dg_center_r,dg_center_i,dg_limit,dg_ref,1,dg_dummy,0);
    resize(dg_ref,4*dg_count); emit_series(4,dg_ref);
}
if (dg_mode>1 && dg_mode<3) {
    dg_fields[6*dg_tw*dg_th];
    dg_anchor_r=dg_center_r; dg_anchor_i=dg_center_i;
    if (dg_local && dg_direct<1) {
        // Rebase to a sample at the middle of this tile. The new anchor and
        // all relative deltas use the same fixed-point grid.
        dg_anchor_r=dg_add(dg_center_r,dg_offset(dg_scale,2*(dg_tx+floor(dg_tw/2))+1-dg_width),1);
        dg_anchor_i=dg_add(dg_center_i,dg_offset(dg_scale,dg_height-2*(dg_ty+floor(dg_th/2))-1),1);
        dg_ref[4*(dg_limit+1)]; dg_local_dummy[6];
        dg_count=dg_orbit(dg_anchor_r,dg_anchor_i,dg_limit,dg_ref,1,dg_local_dummy,0);
        resize(dg_ref,4*dg_count);
    }
    dg_coeff[68]; dg_table[4*dg_count]; dg_prefix[2];
    if (dg_direct<1) {
        if (dg_series_on) { dg_unused=dg_series(dg_ref,dg_count,dg_coeff); }
        if (dg_bla_on) { dg_unused=dg_bla(dg_ref,dg_count,dg_table); }
        dg_cmax=dg_real(dg_scale)*hypot(dg_width,dg_height)/2+2*dg_q;
        if (dg_local) { dg_cmax=dg_real(dg_scale)*hypot(dg_tw,dg_th)+4*dg_q; }
        if (dg_series_on) { dg_unused=dg_series_start(dg_ref,dg_count,dg_coeff,dg_cmax,dg_limit,dg_prefix); }
    }
    dg_y=0;
    while (dg_y<dg_th) {
        dg_di=dg_offset(dg_scale,dg_height-2*(dg_ty+dg_y)-1);
        dg_ci=dg_add(dg_center_i,dg_di,1);
        dg_x=0;
        while (dg_x<dg_tw) {
            dg_dr=dg_offset(dg_scale,2*(dg_tx+dg_x)+1-dg_width);
            dg_cr=dg_add(dg_center_r,dg_dr,1);
            dg_off=6*(dg_y*dg_tw+dg_x);
            if (dg_direct) { dg_unused=dg_orbit(dg_cr,dg_ci,dg_limit,dg_ref,0,dg_fields,dg_off); }
            else {
                dg_delta_r=dg_real(dg_dr); dg_delta_i=dg_real(dg_di);
                if (dg_local) {
                    dg_delta_r=dg_real(dg_add(dg_cr,dg_anchor_r,0-1));
                    dg_delta_i=dg_real(dg_add(dg_ci,dg_anchor_i,0-1));
                }
                dg_unused=dg_fast(dg_cr,dg_ci,dg_delta_r,dg_delta_i,dg_ref,dg_count,dg_coeff,dg_table,dg_fields,dg_off);
            }
            dg_x=dg_x+1;
        }
        dg_y=dg_y+1;
    }
    emit_series(6,dg_fields);
}
if (dg_mode>2) {
    dg_a=dg_add(dg_center_r,dg_center_i,1);
    dg_m=dg_mul(dg_center_r,dg_center_i);
    dg_o=dg_offset(dg_scale,0-3);
    dg_test[3*(dg_l+1)];
    dg_i=0;
    while (dg_i<dg_l+1) {
        dg_test[dg_i]=dg_a[dg_i]; dg_test[dg_i+dg_l+1]=dg_m[dg_i];
        dg_test[dg_i+2*(dg_l+1)]=dg_o[dg_i]; dg_i=dg_i+1;
    }
    emit_series(1,dg_test);
}
