import { Injectable, OnModuleInit } from '@nestjs/common';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { PermissionRepo } from './permission.repo';
import { PERMISSION_KEY } from '../../common/decorators/permission.decorator';
import { In } from 'typeorm';
import { PermissionMetadata } from '../../common/interfaces/permission.interface';

@Injectable()
export class PermissionsService implements OnModuleInit {
  constructor(
    private readonly permissionRepo: PermissionRepo,
    private readonly reflector: Reflector,
    private readonly discoveryService: DiscoveryService,
  ) {}
  async onModuleInit() {
    const controllers = this.discoveryService.getControllers();

    const permissions: PermissionMetadata[] = [];
    for (const wrapper of controllers) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const { instance } = wrapper;
      if (!instance) continue;

      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const prototype = Object.getPrototypeOf(instance);
      const methods = Object.getOwnPropertyNames(prototype).filter(
        (method) => method !== 'constructor',
      );

      for (const method of methods) {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment,@typescript-eslint/no-unsafe-member-access
        const handler = prototype[method];
        const metadata: PermissionMetadata = this.reflector.get(
          PERMISSION_KEY,
          handler,
        );
        if (metadata) {
          permissions.push(metadata);
        }
      }
    }
    const routeCodes = permissions
      .map((p) => p.routeCode)
      .filter((code): code is string => !!code);

    const listPermissions = await this.permissionRepo.findAll({
      where: { route_code: In(routeCodes) },
    });

    const newPermissions = permissions.filter(
      (p) => !listPermissions.some((lp) => lp.route_code === p.routeCode),
    );
    if (newPermissions.length > 0) {
      const formattedPermissions = newPermissions.map(
        ({ routeCode, path, method, display_name }) => ({
          route_code: routeCode,
          path,
          method,
          display_name,
        }),
      );

      await this.permissionRepo.save(formattedPermissions);
    }
  }
  async getGroupedRoutes() {
    const routes = await this.permissionRepo.findAll();

    const groupedRoutes = routes.reduce(
      (acc, { id, route_code, path, method, display_name }) => {
        if (!acc[path]) {
          acc[path] = { path, routes: [] };
        }
        acc[path].routes.push({ id, route_code, path, method, display_name });
        return acc;
      },
      {},
    );

    return Object.values(groupedRoutes);
  }
}
