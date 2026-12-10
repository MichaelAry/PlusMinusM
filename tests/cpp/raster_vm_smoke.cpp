#include "plusminus/api.hpp"
#include "plusminus/vm.hpp"
#include <iostream>
#include <stdexcept>
static void check(bool ok) { if (!ok) throw std::runtime_error("check failed"); }
int main() {
    VM vm;
    vm.run(compileToCommands("a=[1,256]; emit_frame(2,1,a); a[0]=0; point(1,2);"));
    check(vm.rasterFrame.has_value());
    check(vm.rasterFrame->values.at(0)==1 && vm.rasterFrame->values.at(1)==256);
    check(vm.plotEvents.size()==1);
    vm.run(compileToCommands("a=[0,0,1,1]; emit_series(2,a);"));
    check(!vm.rasterFrame.has_value() && vm.plotEvents.empty());
    check(vm.numericSeries.has_value() && vm.numericSeries->stride==2);
    vm.run(compileToCommands("x=1;"));
    check(!vm.numericSeries.has_value() && !vm.rasterFrame.has_value());
    std::cout << "raster_vm_smoke passed\n";
}
